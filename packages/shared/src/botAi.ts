import { inBounds, tileIndex } from "./maps.js";
import { BotDifficulty, GameState, PlayerInput, PlayerState, TileType } from "./types.js";

export interface BotMemory {
  lastDecisionTick: number;
  cachedInput: PlayerInput;
  seq: number;
}

export function createBotMemory(): BotMemory {
  return {
    lastDecisionTick: -999,
    cachedInput: { seq: 0, moveX: 0, moveY: 0, placeBomb: false },
    seq: 0,
  };
}

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
] as const;

function tileAt(state: GameState, tx: number, ty: number): TileType {
  if (!inBounds(tx, ty, state.width, state.height)) return TileType.Wall;
  return state.tiles[tileIndex(tx, ty, state.width)] ?? TileType.Wall;
}

function isWalkable(state: GameState, tx: number, ty: number, botId: string): boolean {
  const t = tileAt(state, tx, ty);
  if (t !== TileType.Floor) return false;
  const b = state.bombs.find((bm) => bm.tx === tx && bm.ty === ty);
  if (b && !b.passThroughIds.includes(botId)) return false;
  return true;
}

/**
 * Builds a grid of danger values:
 * 0 = safe
 * 1 = bomb blast danger / warning
 * 2 = active lethal flame
 */
export function buildDangerGrid(
  state: GameState,
  extraBomb?: { tx: number; ty: number; range: number }
): Uint8Array {
  const { width, height } = state;
  const grid = new Uint8Array(width * height);

  for (const f of state.flames) {
    if (inBounds(f.tx, f.ty, width, height)) {
      grid[tileIndex(f.tx, f.ty, width)] = 2;
    }
  }

  for (const w of state.fallingWarnings) {
    if (inBounds(w.tx, w.ty, width, height)) {
      grid[tileIndex(w.tx, w.ty, width)] = Math.max(grid[tileIndex(w.tx, w.ty, width)]!, 1);
    }
  }

  const allBombs = state.bombs.map((b) => ({ tx: b.tx, ty: b.ty, range: b.range }));
  if (extraBomb) allBombs.push(extraBomb);

  for (const b of allBombs) {
    if (inBounds(b.tx, b.ty, width, height)) {
      grid[tileIndex(b.tx, b.ty, width)] = Math.max(grid[tileIndex(b.tx, b.ty, width)]!, 1);
    }
    for (const d of DIRS) {
      for (let dist = 1; dist <= b.range; dist++) {
        const tx = b.tx + d.dx * dist;
        const ty = b.ty + d.dy * dist;
        const t = tileAt(state, tx, ty);
        if (t === TileType.Wall || t === TileType.SuddenDeath) break;
        grid[tileIndex(tx, ty, width)] = Math.max(grid[tileIndex(tx, ty, width)]!, 1);
        if (t === TileType.Destructible) break;
      }
    }
  }

  return grid;
}

interface BfsNode {
  tx: number;
  ty: number;
  firstDx: number;
  firstDy: number;
  dist: number;
}

function bfsFindTarget(
  state: GameState,
  startTx: number,
  startTy: number,
  botId: string,
  danger: Uint8Array,
  maxDist: number,
  allowDangerWalk: boolean,
  isTarget: (tx: number, ty: number) => boolean
): BfsNode | null {
  const { width, height } = state;
  const visited = new Uint8Array(width * height);
  const queue: BfsNode[] = [{ tx: startTx, ty: startTy, firstDx: 0, firstDy: 0, dist: 0 }];
  visited[tileIndex(startTx, startTy, width)] = 1;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist > 0 && isTarget(cur.tx, cur.ty)) {
      return cur;
    }
    if (cur.dist >= maxDist) continue;

    for (const d of DIRS) {
      const nx = cur.tx + d.dx;
      const ny = cur.ty + d.dy;
      if (!inBounds(nx, ny, width, height)) continue;
      const idx = tileIndex(nx, ny, width);
      if (visited[idx]) continue;
      if (!isWalkable(state, nx, ny, botId)) continue;
      const cellDanger = danger[idx] ?? 0;
      if (cellDanger === 2) continue;
      if (!allowDangerWalk && cellDanger > 0) continue;

      visited[idx] = 1;
      queue.push({
        tx: nx,
        ty: ny,
        firstDx: cur.dist === 0 ? d.dx : cur.firstDx,
        firstDy: cur.dist === 0 ? d.dy : cur.firstDy,
        dist: cur.dist + 1,
      });
    }
  }
  return null;
}

function hasSafeEscapeIfBombPlaced(state: GameState, bot: PlayerState): boolean {
  const btx = Math.floor(bot.x);
  const bty = Math.floor(bot.y);
  const danger = buildDangerGrid(state, { tx: btx, ty: bty, range: bot.fireRange });
  const escape = bfsFindTarget(
    state,
    btx,
    bty,
    bot.id,
    danger,
    6,
    true,
    (tx, ty) => (danger[tileIndex(tx, ty, state.width)] ?? 0) === 0
  );
  return escape !== null;
}

function moveTowardTileCenter(bot: PlayerState, tx: number, ty: number): { moveX: number; moveY: number } {
  const targetX = tx + 0.5;
  const targetY = ty + 0.5;
  const dx = targetX - bot.x;
  const dy = targetY - bot.y;
  if (Math.abs(dx) < 0.06 && Math.abs(dy) < 0.06) return { moveX: 0, moveY: 0 };
  if (Math.abs(dx) >= Math.abs(dy)) {
    // Center Y slightly if aligned
    return { moveX: Math.sign(dx), moveY: Math.abs(dy) > 0.12 ? Math.sign(dy) * 0.4 : 0 };
  }
  return { moveX: Math.abs(dx) > 0.12 ? Math.sign(dx) * 0.4 : 0, moveY: Math.sign(dy) };
}

function isAdjacentTo(tx: number, ty: number, pred: (nx: number, ny: number) => boolean): boolean {
  return DIRS.some((d) => pred(tx + d.dx, ty + d.dy));
}

export function computeBotInput(
  state: GameState,
  botId: string,
  memory: BotMemory
): PlayerInput {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || !bot.alive || state.phase !== "playing") {
    return { seq: memory.seq, moveX: 0, moveY: 0, placeBomb: false };
  }

  const diff: BotDifficulty = bot.botDifficulty ?? "medium";
  const decisionPeriodTicks = diff === "easy" ? 10 : diff === "medium" ? 5 : 2;

  if (state.tick - memory.lastDecisionTick < decisionPeriodTicks) {
    // Keep moving smoothly between decisions, never spam placeBomb
    return { ...memory.cachedInput, placeBomb: false };
  }
  memory.lastDecisionTick = state.tick;
  memory.seq++;

  const btx = Math.floor(bot.x);
  const bty = Math.floor(bot.y);
  const danger = buildDangerGrid(state);
  const curDanger = danger[tileIndex(btx, bty, state.width)] ?? 0;

  let moveX = 0;
  let moveY = 0;
  let placeBomb = false;

  // 1. If in danger, immediately BFS to nearest safe tile
  if (curDanger > 0) {
    const safeNode = bfsFindTarget(
      state,
      btx,
      bty,
      bot.id,
      danger,
      diff === "easy" ? 6 : 10,
      true,
      (tx, ty) => (danger[tileIndex(tx, ty, state.width)] ?? 0) === 0
    );
    if (safeNode) {
      const m = moveTowardTileCenter(bot, btx + safeNode.firstDx, bty + safeNode.firstDy);
      moveX = m.moveX;
      moveY = m.moveY;
    }
    memory.cachedInput = { seq: memory.seq, moveX, moveY, placeBomb: false };
    return memory.cachedInput;
  }

  // Easy bots occasionally pause briefly
  if (diff === "easy" && (state.tick + bot.slotIndex * 17) % 23 === 0) {
    memory.cachedInput = { seq: memory.seq, moveX: 0, moveY: 0, placeBomb: false };
    return memory.cachedInput;
  }

  // 2. Collect nearby safe powerup
  const puNode = bfsFindTarget(
    state,
    btx,
    bty,
    bot.id,
    danger,
    diff === "hard" ? 9 : 6,
    false,
    (tx, ty) => state.powerups.some((pu) => pu.tx === tx && pu.ty === ty)
  );
  if (puNode) {
    const m = moveTowardTileCenter(bot, btx + puNode.firstDx, bty + puNode.firstDy);
    memory.cachedInput = { seq: memory.seq, moveX: m.moveX, moveY: m.moveY, placeBomb: false };
    return memory.cachedInput;
  }

  // 3. Check if we can place a bomb safely right here (to hit enemy or destructible)
  const canDrop =
    bot.activeBombs < bot.maxBombs &&
    !state.bombs.some((b) => b.tx === btx && b.ty === bty) &&
    hasSafeEscapeIfBombPlaced(state, bot);

  if (canDrop) {
    const enemyNearby = state.players.some((p) => {
      if (!p.alive || p.id === bot.id) return false;
      const etx = Math.floor(p.x);
      const ety = Math.floor(p.y);
      const dist = Math.abs(etx - btx) + Math.abs(ety - bty);
      return dist <= Math.min(bot.fireRange, 3) && (etx === btx || ety === bty || dist <= 2);
    });
    const crateAdjacent = isAdjacentTo(btx, bty, (nx, ny) => tileAt(state, nx, ny) === TileType.Destructible);

    if ((enemyNearby && diff !== "easy") || crateAdjacent) {
      placeBomb = true;
      // Immediately step toward escape direction
      const futureDanger = buildDangerGrid(state, { tx: btx, ty: bty, range: bot.fireRange });
      const esc = bfsFindTarget(
        state,
        btx,
        bty,
        bot.id,
        futureDanger,
        6,
        true,
        (tx, ty) => (futureDanger[tileIndex(tx, ty, state.width)] ?? 0) === 0
      );
      if (esc) {
        const m = moveTowardTileCenter(bot, btx + esc.firstDx, bty + esc.firstDy);
        moveX = m.moveX;
        moveY = m.moveY;
      }
      memory.cachedInput = { seq: memory.seq, moveX, moveY, placeBomb };
      return memory.cachedInput;
    }
  }

  // 4. Seek nearest destructible block or opponent on safe tiles
  const huntNode = bfsFindTarget(
    state,
    btx,
    bty,
    bot.id,
    danger,
    diff === "hard" ? 16 : 11,
    false,
    (tx, ty) => {
      const nearEnemy = state.players.some(
        (p) => p.alive && p.id !== bot.id && Math.abs(Math.floor(p.x) - tx) + Math.abs(Math.floor(p.y) - ty) <= 1
      );
      if (diff !== "easy" && nearEnemy) return true;
      return isAdjacentTo(tx, ty, (nx, ny) => tileAt(state, nx, ny) === TileType.Destructible);
    }
  );

  if (huntNode) {
    const m = moveTowardTileCenter(bot, btx + huntNode.firstDx, bty + huntNode.firstDy);
    moveX = m.moveX;
    moveY = m.moveY;
  }

  memory.cachedInput = { seq: memory.seq, moveX, moveY, placeBomb };
  return memory.cachedInput;
}
