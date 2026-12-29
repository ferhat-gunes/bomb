import { inBounds, tileIndex } from "./maps.js";
import { BotDifficulty, GameState, PlayerInput, PlayerState, TileType } from "./types.js";

export interface BotMemory {
  lastDecisionTick: number;
  cachedInput: PlayerInput;
  seq: number;
  lastDirX: number;
  lastDirY: number;
  turnPauseUntilTick: number;
}

export function createBotMemory(): BotMemory {
  return {
    lastDecisionTick: -999,
    cachedInput: { seq: 0, moveX: 0, moveY: 0, placeBomb: false },
    seq: 0,
    lastDirX: 0,
    lastDirY: 0,
    turnPauseUntilTick: 0,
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
  extraBomb?: { tx: number; ty: number; range: number },
  maxEnemyFuseMs?: number,
  botId?: string
): Uint8Array {
  const { width, height } = state;
  const grid = new Uint8Array(width * height);
  const bot = botId ? state.players.find((p) => p.id === botId) : undefined;
  const botTx = bot ? Math.floor(bot.x) : -1;
  const botTy = bot ? Math.floor(bot.y) : -1;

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

  const allBombs: Array<{ tx: number; ty: number; range: number }> = [];
  for (const b of state.bombs) {
    const isOwn = botId !== undefined && b.ownerId === botId;
    const targetTx = b.tossDurationMs && b.tossTargetX !== undefined ? Math.floor(b.tossTargetX) : b.tx;
    const targetTy = b.tossDurationMs && b.tossTargetY !== undefined ? Math.floor(b.tossTargetY) : b.ty;
    const isUnderBot = bot !== undefined && targetTx === botTx && targetTy === botTy;
    const isMoving = b.slideDx !== 0 || b.slideDy !== 0 || Boolean(b.tossDurationMs);
    if (
      maxEnemyFuseMs !== undefined &&
      !isOwn &&
      !isUnderBot &&
      !isMoving &&
      b.fuseMs > maxEnemyFuseMs
    ) {
      continue;
    }
    allBombs.push({ tx: targetTx, ty: targetTy, range: b.range });
  }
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
  if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) return { moveX: 0, moveY: 0 };
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { moveX: Math.sign(dx), moveY: 0 };
  }
  return { moveX: 0, moveY: Math.sign(dy) };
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
  const decisionPeriodTicks = diff === "easy" ? 28 : diff === "medium" ? 18 : 10;
  const maxEnemyFuseMs = diff === "easy" ? 950 : diff === "medium" ? 1350 : 1750;
  const turnPauseTicks = diff === "easy" ? 14 : diff === "medium" ? 9 : 5;

  const btx = Math.floor(bot.x);
  const bty = Math.floor(bot.y);
  const danger = buildDangerGrid(state, undefined, maxEnemyFuseMs, bot.id);
  const curDanger = danger[tileIndex(btx, bty, state.width)] ?? 0;

  if (curDanger > 0) {
    memory.turnPauseUntilTick = 0;
  }

  if (curDanger === 0 && state.tick < memory.turnPauseUntilTick) {
    return { seq: memory.seq, moveX: 0, moveY: 0, placeBomb: false };
  }

  if (curDanger === 0 && memory.turnPauseUntilTick > 0 && state.tick >= memory.turnPauseUntilTick) {
    memory.turnPauseUntilTick = 0;
    memory.lastDecisionTick = -999; // Immediately pick & move in the new direction without double-freeze
  }

  if (curDanger === 0 && state.tick - memory.lastDecisionTick < decisionPeriodTicks) {
    return { ...memory.cachedInput, placeBomb: false };
  }
  memory.lastDecisionTick = state.tick;
  memory.seq++;

  const commitDirection = (mx: number, my: number, dropBomb: boolean): PlayerInput => {
    const sx = Math.sign(mx);
    const sy = Math.sign(my);
    const changed =
      (memory.lastDirX !== 0 || memory.lastDirY !== 0) &&
      (sx !== 0 || sy !== 0) &&
      (sx !== memory.lastDirX || sy !== memory.lastDirY);

    if (curDanger === 0 && changed && !dropBomb) {
      memory.turnPauseUntilTick = state.tick + turnPauseTicks;
      memory.lastDirX = sx;
      memory.lastDirY = sy;
      memory.cachedInput = { seq: memory.seq, moveX: 0, moveY: 0, placeBomb: false };
      return memory.cachedInput;
    }
    memory.lastDirX = sx;
    memory.lastDirY = sy;
    memory.cachedInput = { seq: memory.seq, moveX: mx, moveY: my, placeBomb: dropBomb };
    return memory.cachedInput;
  };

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
    return commitDirection(m.moveX, m.moveY, false);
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

    if ((enemyNearby && (diff !== "easy" || state.tick % 2 === 0)) || crateAdjacent) {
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

  // 4. Seek nearest destructible block or opponent across the full map
  const maxHuntDist = state.width + state.height;
  const huntNode = bfsFindTarget(
    state,
    btx,
    bty,
    bot.id,
    danger,
    maxHuntDist,
    false,
    (tx, ty) => {
      const nearEnemy = state.players.some(
        (p) => p.alive && p.id !== bot.id && Math.abs(Math.floor(p.x) - tx) + Math.abs(Math.floor(p.y) - ty) <= 1
      );
      if (nearEnemy) return true;
      return isAdjacentTo(tx, ty, (nx, ny) => tileAt(state, nx, ny) === TileType.Destructible);
    }
  );

  if (huntNode) {
    const m = moveTowardTileCenter(bot, btx + huntNode.firstDx, bty + huntNode.firstDy);
    moveX = m.moveX;
    moveY = m.moveY;
  } else {
    // Anti-camping patrol fallback: leave corners and head toward nearest opponent or arena center
    const opponents = state.players.filter((p) => p.alive && p.id !== bot.id);
    const goal = opponents.length > 0
      ? opponents.reduce((best, p) => {
          const dBest = Math.abs(Math.floor(best.x) - btx) + Math.abs(Math.floor(best.y) - bty);
          const dCur = Math.abs(Math.floor(p.x) - btx) + Math.abs(Math.floor(p.y) - bty);
          return dCur < dBest ? p : best;
        })
      : null;
    const targetX = goal ? Math.floor(goal.x) : Math.floor(state.width / 2);
    const targetY = goal ? Math.floor(goal.y) : Math.floor(state.height / 2);
    const curGoalDist = Math.abs(targetX - btx) + Math.abs(targetY - bty);

    let bestStep: { dx: number; dy: number; score: number } | null = null;
    for (const d of DIRS) {
      const nx = btx + d.dx;
      const ny = bty + d.dy;
      if (!inBounds(nx, ny, state.width, state.height)) continue;
      if (!isWalkable(state, nx, ny, bot.id)) continue;
      if ((danger[tileIndex(nx, ny, state.width)] ?? 0) > 0) continue;
      const newDist = Math.abs(targetX - nx) + Math.abs(targetY - ny);
      const score = curGoalDist - newDist;
      if (!bestStep || score > bestStep.score) {
        bestStep = { dx: d.dx, dy: d.dy, score };
      }
    }
    if (bestStep) {
      const m = moveTowardTileCenter(bot, btx + bestStep.dx, bty + bestStep.dy);
      moveX = m.moveX;
      moveY = m.moveY;
    }
  }

  memory.cachedInput = { seq: memory.seq, moveX, moveY, placeBomb };
  return commitDirection(moveX, moveY, placeBomb);
}
