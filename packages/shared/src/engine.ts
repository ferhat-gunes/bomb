import {
  BASE_PLAYER_SPEED_TILES,
  BOMB_CHAIN_DELAY_MS,
  BOMB_COLLISION_RADIUS,
  BOMB_FUSE_MS,
  BOMB_TOSS_DISTANCE_TILES,
  BOMB_TOSS_DURATION_MS,
  BOMB_TOSS_MIN_AGE_MS,
  CORNER_SLIDE_THRESHOLD,
  COUNTDOWN_DURATION_MS,
  DAMAGE_IFRAMES_MS,
  EXPLOSION_DURATION_MS,
  INITIAL_FIRE_RANGE,
  INITIAL_MAX_BOMBS,
  INITIAL_PLAYER_HP,
  KICK_SPEED_TILES_PER_SEC,
  MATCH_DURATION_MS,
  MATCH_FINISH_HOLD_MS,
  MAX_BOMBS,
  MAX_RANGE,
  MAX_SPEED_TIER,
  PLAYER_HITBOX_RADIUS,
  PLAYER_RING_COLORS,
  POWERUP_BONUS_SCORE,
  POWERUP_DROP_CHANCE,
  POWERUP_WEIGHTS,
  SCORE_PER_BLOCK,
  SCORE_PER_KILL,
  SCORE_PER_SURVIVAL_SEC,
  SCORE_WIN_BONUS,
  SHIELD_IFRAMES_MS,
  SPEED_STEP_TILES,
  SUDDEN_DEATH_RING_INTERVAL_MS,
  SUDDEN_DEATH_START_MS,
  SUDDEN_DEATH_STEP_MS,
  SUDDEN_DEATH_TELEGRAPH_MS,
  TICK_RATE,
  getCharacterMeta,
} from "./constants.js";
import { buildSpiralOrder, generateMap, getSpawnCorners, inBounds, mulberry32, tileIndex } from "./maps.js";
import {
  BombState,
  BotDifficulty,
  Direction,
  FlamePart,
  GameState,
  MapId,
  PlayerInput,
  PlayerState,
  PowerupType,
  ScoreEntry,
  TileType,
} from "./types.js";

export interface MatchParticipantInit {
  id: string;
  name: string;
  characterId: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
}

export interface CreateMatchOptions {
  mapId: MapId;
  seed?: number;
  participants: MatchParticipantInit[];
  skipCountdown?: boolean;
  endOnHumanDeath?: boolean;
}

export function createMatchState(opts: CreateMatchOptions): GameState {
  const seed = opts.seed ?? Math.floor(Math.random() * 0x7fffffff);
  const { width, height, tiles } = generateMap(opts.mapId, seed);
  const corners = getSpawnCorners(width, height);
  const spiralOrder = buildSpiralOrder(width, height);

  const players: PlayerState[] = opts.participants.slice(0, 4).map((p, idx) => {
    const corner = corners[idx] ?? corners[0]!;
    const meta = getCharacterMeta(p.characterId);
    const stats = meta.stats;
    return {
      id: p.id,
      name: p.name,
      characterId: p.characterId,
      slotIndex: idx,
      ringColor: PLAYER_RING_COLORS[idx % PLAYER_RING_COLORS.length]!,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty,
      connected: true,
      x: corner.tx + 0.5,
      y: corner.ty + 0.5,
      dir: idx >= 2 ? "N" : "S",
      moving: false,
      alive: true,
      hp: stats.hp,
      maxHp: stats.hp,
      maxBombs: stats.maxBombs,
      activeBombs: 0,
      fireRange: stats.fireRange,
      speedTier: stats.speedTier,
      hasKick: stats.hasKick,
      hasShield: stats.hasShield,
      invulnMs: 0,
      kills: 0,
      blocksDestroyed: 0,
      bonusScore: 0,
      survivedMs: 0,
      lastProcessedInputSeq: 0,
    };
  });

  return {
    seed,
    mapId: opts.mapId,
    width,
    height,
    tiles,
    tick: 0,
    phase: opts.skipCountdown ? "playing" : "countdown",
    countdownMs: opts.skipCountdown ? 0 : COUNTDOWN_DURATION_MS,
    remainingMs: MATCH_DURATION_MS,
    finishHoldMs: MATCH_FINISH_HOLD_MS,
    suddenDeathActive: false,
    suddenDeathNextStepMs: 0,
    suddenDeathIndex: 0,
    suddenDeathRing: 0,
    spiralOrder,
    fallingWarnings: [],
    players,
    bombs: [],
    flames: [],
    powerups: [],
    events: [],
    endOnHumanDeath: opts.endOnHumanDeath ?? false,
    winnerId: null,
    scoreboard: [],
  };
}

function getTile(state: GameState, tx: number, ty: number): TileType {
  if (!inBounds(tx, ty, state.width, state.height)) return TileType.Wall;
  return state.tiles[tileIndex(tx, ty, state.width)] ?? TileType.Wall;
}

function setTile(state: GameState, tx: number, ty: number, tile: TileType): void {
  if (!inBounds(tx, ty, state.width, state.height)) return;
  state.tiles[tileIndex(tx, ty, state.width)] = tile;
}

function isSolidTile(t: TileType): boolean {
  return t === TileType.Wall || t === TileType.Destructible || t === TileType.SuddenDeath;
}

function bombAtTile(state: GameState, tx: number, ty: number): BombState | undefined {
  return state.bombs.find((b) => !b.tossDurationMs && b.tx === tx && b.ty === ty);
}

function playerOverlapsTile(px: number, py: number, tx: number, ty: number, radius = PLAYER_HITBOX_RADIUS): boolean {
  const minX = tx;
  const maxX = tx + 1;
  const minY = ty;
  const maxY = ty + 1;
  const cx = Math.max(minX, Math.min(px, maxX));
  const cy = Math.max(minY, Math.min(py, maxY));
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy < radius * radius;
}

function isCellBlockedForPlayer(
  state: GameState,
  tx: number,
  ty: number,
  player: PlayerState
): { blocked: boolean; bomb?: BombState } {
  if (isSolidTile(getTile(state, tx, ty))) {
    return { blocked: true };
  }
  const b = bombAtTile(state, tx, ty);
  if (b) {
    if (b.passThroughIds.includes(player.id)) {
      return { blocked: false, bomb: b };
    }
    return { blocked: true, bomb: b };
  }
  return { blocked: false };
}

const BOMB_SOLID_DIST = PLAYER_HITBOX_RADIUS + BOMB_COLLISION_RADIUS;

function canStandAt(state: GameState, x: number, y: number, player: PlayerState): boolean {
  const r = PLAYER_HITBOX_RADIUS;
  const minTx = Math.floor(x - r);
  const maxTx = Math.floor(x + r);
  const minTy = Math.floor(y - r);
  const maxTy = Math.floor(y + r);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isSolidTile(getTile(state, tx, ty)) && playerOverlapsTile(x, y, tx, ty, r)) {
        return false;
      }
    }
  }

  for (const b of state.bombs) {
    if (b.tossDurationMs) continue;
    if (b.passThroughIds.includes(player.id)) continue;
    if (Math.hypot(x - b.x, y - b.y) < BOMB_SOLID_DIST) {
      return false;
    }
  }
  return true;
}

function tryKickBomb(state: GameState, player: PlayerState, dx: number, dy: number): void {
  if (!player.hasKick) return;
  const adx = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
  const ady = adx === 0 ? Math.sign(dy) : 0;
  if (adx === 0 && ady === 0) return;

  const ptx = Math.floor(player.x);
  const pty = Math.floor(player.y);
  const targetTx = ptx + adx;
  const targetTy = pty + ady;
  const bomb = bombAtTile(state, targetTx, targetTy);
  if (!bomb || bomb.slideDx !== 0 || bomb.slideDy !== 0) return;

  // Only kick if player is actually pushing toward the bomb center
  const nextTx = bomb.tx + adx;
  const nextTy = bomb.ty + ady;
  if (isSolidTile(getTile(state, nextTx, nextTy))) return;
  if (bombAtTile(state, nextTx, nextTy)) return;

  bomb.slideDx = adx;
  bomb.slideDy = ady;
  state.events.push({ type: "bomb_kicked", tx: bomb.tx, ty: bomb.ty, playerId: player.id });
}

function findTossLandingTile(
  state: GameState,
  startTx: number,
  startTy: number,
  dx: number,
  dy: number
): { tx: number; ty: number } | null {
  const maxDim = Math.max(state.width, state.height);
  const isValidLanding = (tx: number, ty: number) =>
    tx >= 1 &&
    tx <= state.width - 2 &&
    ty >= 1 &&
    ty <= state.height - 2 &&
    getTile(state, tx, ty) === TileType.Floor &&
    !bombAtTile(state, tx, ty);

  // Forward scan starting at BOMB_TOSS_DISTANCE_TILES (flies over walls/crates/bombs)
  for (let dist = BOMB_TOSS_DISTANCE_TILES; dist <= maxDim; dist++) {
    const tx = startTx + dx * dist;
    const ty = startTy + dy * dist;
    if (tx < 1 || tx > state.width - 2 || ty < 1 || ty > state.height - 2) break;
    if (isValidLanding(tx, ty)) return { tx, ty };
  }

  // Fallback backward scan from BOMB_TOSS_DISTANCE_TILES - 1 down to 1
  for (let dist = BOMB_TOSS_DISTANCE_TILES - 1; dist >= 1; dist--) {
    const tx = startTx + dx * dist;
    const ty = startTy + dy * dist;
    if (isValidLanding(tx, ty)) return { tx, ty };
  }

  return null;
}

function tryTossBomb(state: GameState, player: PlayerState, bomb: BombState): boolean {
  if (!player.hasKick || bomb.tossDurationMs) return false;
  const dx = player.dir === "E" ? 1 : player.dir === "W" ? -1 : 0;
  const dy = player.dir === "S" ? 1 : player.dir === "N" ? -1 : 0;
  const land = findTossLandingTile(state, bomb.tx, bomb.ty, dx, dy);
  if (!land) return false;

  bomb.slideDx = 0;
  bomb.slideDy = 0;
  bomb.passThroughIds = [];
  bomb.tossStartX = bomb.x;
  bomb.tossStartY = bomb.y;
  bomb.tossTargetX = land.tx + 0.5;
  bomb.tossTargetY = land.ty + 0.5;
  bomb.tossElapsedMs = 0;
  bomb.tossDurationMs = BOMB_TOSS_DURATION_MS;
  state.events.push({ type: "bomb_kicked", tx: bomb.tx, ty: bomb.ty, playerId: player.id });
  return true;
}

function movePlayerWithCornerSlide(state: GameState, player: PlayerState, ix: number, iy: number, dt: number): void {
  const len = Math.hypot(ix, iy);
  if (len < 0.01) {
    player.moving = false;
    return;
  }

  const nx = ix / len;
  const ny = iy / len;
  player.moving = true;

  if (Math.abs(nx) >= Math.abs(ny)) {
    player.dir = nx > 0 ? "E" : "W";
  } else {
    player.dir = ny > 0 ? "S" : "N";
  }

  const speed = BASE_PLAYER_SPEED_TILES + player.speedTier * SPEED_STEP_TILES;
  const stepDist = speed * dt;

  // Move X with enhanced early & late corner sliding
  if (Math.abs(nx) > 0.01) {
    const targetX = player.x + nx * stepDist;
    if (canStandAt(state, targetX, player.y, player)) {
      player.x = targetX;
    } else {
      tryKickBomb(state, player, Math.sign(nx), 0);
      const curTy = Math.floor(player.y);
      const centerY = curTy + 0.5;
      const aheadTx = Math.floor(player.x + Math.sign(nx) * (PLAYER_HITBOX_RADIUS + 0.18));
      const slideStep = stepDist * 1.2;
      let slid = false;

      if (Math.abs(player.y - centerY) <= CORNER_SLIDE_THRESHOLD && !isCellBlockedForPlayer(state, aheadTx, curTy, player).blocked) {
        const slideDir = Math.sign(centerY - player.y);
        const slideY = player.y + slideDir * Math.min(slideStep, Math.abs(centerY - player.y));
        if (canStandAt(state, player.x, slideY, player)) {
          player.y = slideY;
          slid = true;
        }
      }

      if (!slid) {
        const adjTy = player.y < centerY ? curTy - 1 : curTy + 1;
        const adjCenterY = adjTy + 0.5;
        if (Math.abs(player.y - adjCenterY) <= 0.88 && !isCellBlockedForPlayer(state, aheadTx, adjTy, player).blocked) {
          const slideDir = Math.sign(adjCenterY - player.y);
          const slideY = player.y + slideDir * Math.min(slideStep, Math.abs(adjCenterY - player.y));
          if (canStandAt(state, player.x, slideY, player)) {
            player.y = slideY;
            slid = true;
          }
        }
      }

      if (slid && canStandAt(state, targetX, player.y, player)) {
        player.x = targetX;
      }
    }
  }

  // Move Y with enhanced early & late corner sliding
  if (Math.abs(ny) > 0.01) {
    const targetY = player.y + ny * stepDist;
    if (canStandAt(state, player.x, targetY, player)) {
      player.y = targetY;
    } else {
      tryKickBomb(state, player, 0, Math.sign(ny));
      const curTx = Math.floor(player.x);
      const centerX = curTx + 0.5;
      const aheadTy = Math.floor(player.y + Math.sign(ny) * (PLAYER_HITBOX_RADIUS + 0.18));
      const slideStep = stepDist * 1.2;
      let slid = false;

      if (Math.abs(player.x - centerX) <= CORNER_SLIDE_THRESHOLD && !isCellBlockedForPlayer(state, curTx, aheadTy, player).blocked) {
        const slideDir = Math.sign(centerX - player.x);
        const slideX = player.x + slideDir * Math.min(slideStep, Math.abs(centerX - player.x));
        if (canStandAt(state, slideX, player.y, player)) {
          player.x = slideX;
          slid = true;
        }
      }

      if (!slid) {
        const adjTx = player.x < centerX ? curTx - 1 : curTx + 1;
        const adjCenterX = adjTx + 0.5;
        if (Math.abs(player.x - adjCenterX) <= 0.88 && !isCellBlockedForPlayer(state, adjTx, aheadTy, player).blocked) {
          const slideDir = Math.sign(adjCenterX - player.x);
          const slideX = player.x + slideDir * Math.min(slideStep, Math.abs(adjCenterX - player.x));
          if (canStandAt(state, slideX, player.y, player)) {
            player.x = slideX;
            slid = true;
          }
        }
      }

      if (slid && canStandAt(state, player.x, targetY, player)) {
        player.y = targetY;
      }
    }
  }
}

function rollPowerup(seed: number, tx: number, ty: number): PowerupType | null {
  const rng = mulberry32((seed ^ (tx * 73856093) ^ (ty * 19349663)) >>> 0);
  if (rng() > POWERUP_DROP_CHANCE) return null;
  const total = POWERUP_WEIGHTS.reduce((s, w) => s + w.weight, 0);
  let pick = rng() * total;
  for (const item of POWERUP_WEIGHTS) {
    pick -= item.weight;
    if (pick <= 0) return item.type;
  }
  return "bomb_up";
}

function addFlame(state: GameState, tx: number, ty: number, part: FlamePart, ownerId: string): void {
  const existing = state.flames.find((f) => f.tx === tx && f.ty === ty);
  if (existing) {
    existing.remainingMs = EXPLOSION_DURATION_MS;
    existing.durationMs = EXPLOSION_DURATION_MS;
    if (part === "center") existing.part = "center";
    return;
  }
  state.flames.push({
    tx,
    ty,
    part,
    ownerId,
    remainingMs: EXPLOSION_DURATION_MS,
    durationMs: EXPLOSION_DURATION_MS,
  });
}

function detonateBombs(state: GameState, initialBombIds: string[]): void {
  const queue = [...initialBombIds];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);

    const bIdx = state.bombs.findIndex((b) => b.id === id);
    if (bIdx === -1) continue;
    const bomb = state.bombs[bIdx]!;
    state.bombs.splice(bIdx, 1);

    const owner = state.players.find((p) => p.id === bomb.ownerId);
    if (owner && owner.activeBombs > 0) {
      owner.activeBombs--;
    }

    state.events.push({
      type: "bomb_exploded",
      tx: bomb.tx,
      ty: bomb.ty,
      chain: Boolean(bomb.chainTriggered),
      maxRange: bomb.range,
    });

    addFlame(state, bomb.tx, bomb.ty, "center", bomb.ownerId);

    // Check if another stationary bomb shares this exact tile -> schedule 0.5s domino trigger
    for (const other of state.bombs) {
      if (!other.tossDurationMs && other.tx === bomb.tx && other.ty === bomb.ty && !visited.has(other.id)) {
        if (!other.chainTriggered) {
          other.chainTriggered = true;
          other.fuseMs = Math.min(other.fuseMs, BOMB_CHAIN_DELAY_MS);
        }
      }
    }

    const dirs: Array<{ dx: number; dy: number; arm: FlamePart; tip: FlamePart }> = [
      { dx: 0, dy: -1, arm: "arm_v", tip: "tip_n" },
      { dx: 0, dy: 1, arm: "arm_v", tip: "tip_s" },
      { dx: 1, dy: 0, arm: "arm_h", tip: "tip_e" },
      { dx: -1, dy: 0, arm: "arm_h", tip: "tip_w" },
    ];

    for (const d of dirs) {
      for (let dist = 1; dist <= bomb.range; dist++) {
        const tx = bomb.tx + d.dx * dist;
        const ty = bomb.ty + d.dy * dist;
        const tile = getTile(state, tx, ty);

        if (tile === TileType.Wall || tile === TileType.SuddenDeath) {
          break;
        }

        if (tile === TileType.Destructible) {
          setTile(state, tx, ty, TileType.Floor);
          if (owner) owner.blocksDestroyed++;
          state.events.push({ type: "block_destroyed", tx, ty, playerId: bomb.ownerId });
          addFlame(state, tx, ty, d.tip, bomb.ownerId);

          const drop = rollPowerup(state.seed, tx, ty);
          if (drop) {
            const immuneTicks = Math.ceil(((EXPLOSION_DURATION_MS + BOMB_CHAIN_DELAY_MS + 250) / 1000) * TICK_RATE);
            state.powerups.push({
              id: `pu_${state.tick}_${tx}_${ty}`,
              tx,
              ty,
              type: drop,
              spawnedTick: state.tick,
              immuneUntilTick: state.tick + immuneTicks,
            });
          }
          break;
        }

        const hitBomb = state.bombs.find((b) => !b.tossDurationMs && b.tx === tx && b.ty === ty && !visited.has(b.id));
        const isLast = dist === bomb.range;
        addFlame(state, tx, ty, isLast ? d.tip : d.arm, bomb.ownerId);

        if (hitBomb) {
          if (!hitBomb.chainTriggered) {
            hitBomb.chainTriggered = true;
            hitBomb.fuseMs = Math.min(hitBomb.fuseMs, BOMB_CHAIN_DELAY_MS);
          }
          break;
        }
      }
    }
  }
}

function updateSlidingBombs(state: GameState, dt: number): void {
  const dtMs = dt * 1000;
  for (const bomb of state.bombs) {
    // Airborne thrown bombs fly over walls, blocks and players
    if (bomb.tossDurationMs) {
      bomb.tossElapsedMs = (bomb.tossElapsedMs ?? 0) + dtMs;
      const t = Math.min(1, bomb.tossElapsedMs / bomb.tossDurationMs);
      const sx = bomb.tossStartX ?? bomb.x;
      const sy = bomb.tossStartY ?? bomb.y;
      const tx = bomb.tossTargetX ?? bomb.x;
      const ty = bomb.tossTargetY ?? bomb.y;
      bomb.x = sx + (tx - sx) * t;
      bomb.y = sy + (ty - sy) * t;
      bomb.tx = Math.floor(bomb.x);
      bomb.ty = Math.floor(bomb.y);

      if (t >= 1) {
        let landTx = Math.floor(tx);
        let landTy = Math.floor(ty);
        const isLandable = (cx: number, cy: number) =>
          cx >= 1 &&
          cx <= state.width - 2 &&
          cy >= 1 &&
          cy <= state.height - 2 &&
          getTile(state, cx, cy) === TileType.Floor &&
          !state.bombs.some((b) => b.id !== bomb.id && !b.tossDurationMs && b.tx === cx && b.ty === cy);

        if (!isLandable(landTx, landTy)) {
          let found: { tx: number; ty: number } | null = null;
          for (let r = 1; r <= 4 && !found; r++) {
            for (let dy = -r; dy <= r && !found; dy++) {
              for (let dx = -r; dx <= r && !found; dx++) {
                if (Math.abs(dx) + Math.abs(dy) !== r) continue;
                const nx = landTx + dx;
                const ny = landTy + dy;
                if (isLandable(nx, ny)) found = { tx: nx, ty: ny };
              }
            }
          }
          if (found) {
            landTx = found.tx;
            landTy = found.ty;
          } else {
            bomb.fuseMs = 0;
          }
        }

        bomb.x = landTx + 0.5;
        bomb.y = landTy + 0.5;
        bomb.tx = landTx;
        bomb.ty = landTy;
        delete bomb.tossStartX;
        delete bomb.tossStartY;
        delete bomb.tossTargetX;
        delete bomb.tossTargetY;
        delete bomb.tossElapsedMs;
        delete bomb.tossDurationMs;
        bomb.passThroughIds = state.players
          .filter((p) => p.alive && Math.hypot(p.x - bomb.x, p.y - bomb.y) < BOMB_SOLID_DIST)
          .map((p) => p.id);
      }
      continue;
    }

    // Update passThroughIds: remove players once they clear the bomb's circle radius
    if (bomb.passThroughIds.length > 0) {
      bomb.passThroughIds = bomb.passThroughIds.filter((pid) => {
        const p = state.players.find((pl) => pl.id === pid && pl.alive);
        return p ? Math.hypot(p.x - bomb.x, p.y - bomb.y) < BOMB_SOLID_DIST : false;
      });
    }

    if (bomb.slideDx === 0 && bomb.slideDy === 0) continue;

    const nextX = bomb.x + bomb.slideDx * KICK_SPEED_TILES_PER_SEC * dt;
    const nextY = bomb.y + bomb.slideDy * KICK_SPEED_TILES_PER_SEC * dt;
    const leadTx = Math.floor(nextX + bomb.slideDx * 0.48);
    const leadTy = Math.floor(nextY + bomb.slideDy * 0.48);

    const tile = getTile(state, leadTx, leadTy);
    const hitOtherBomb = state.bombs.some((b) => b.id !== bomb.id && b.tx === leadTx && b.ty === leadTy);
    const hitPlayer = state.players.some(
      (p) => p.alive && !bomb.passThroughIds.includes(p.id) && playerOverlapsTile(p.x, p.y, leadTx, leadTy, 0.32)
    );

    if (isSolidTile(tile) || hitOtherBomb || hitPlayer) {
      bomb.slideDx = 0;
      bomb.slideDy = 0;
      bomb.x = bomb.tx + 0.5;
      bomb.y = bomb.ty + 0.5;
    } else {
      bomb.x = nextX;
      bomb.y = nextY;
      bomb.tx = Math.floor(bomb.x);
      bomb.ty = Math.floor(bomb.y);
    }
  }
}

function applyPowerup(player: PlayerState, type: PowerupType): boolean {
  switch (type) {
    case "bomb_up":
      if (player.maxBombs >= MAX_BOMBS) return false;
      player.maxBombs = Math.min(MAX_BOMBS, player.maxBombs + 1);
      return true;
    case "fire_up":
      if (player.fireRange >= MAX_RANGE) return false;
      player.fireRange = Math.min(MAX_RANGE, player.fireRange + 1);
      return true;
    case "speed_up":
      if (player.speedTier >= MAX_SPEED_TIER) return false;
      player.speedTier = Math.min(MAX_SPEED_TIER, player.speedTier + 1);
      return true;
    case "kick":
      if (player.hasKick) return false;
      player.hasKick = true;
      return true;
    case "shield":
      if (player.hasShield) return false;
      player.hasShield = true;
      return true;
  }
}

function getRingCells(width: number, height: number, ring: number): Array<{ tx: number; ty: number }> {
  const minX = 1 + ring;
  const maxX = width - 2 - ring;
  const minY = 1 + ring;
  const maxY = height - 2 - ring;
  if (minX >= maxX || minY >= maxY) return [];

  const cells: Array<{ tx: number; ty: number }> = [];
  for (let x = minX; x <= maxX; x++) cells.push({ tx: x, ty: minY });
  for (let y = minY + 1; y <= maxY; y++) cells.push({ tx: maxX, ty: y });
  for (let x = maxX - 1; x >= minX; x--) cells.push({ tx: x, ty: maxY });
  for (let y = maxY - 1; y >= minY + 1; y--) cells.push({ tx: minX, ty: y });
  return cells;
}

function updateSuddenDeath(state: GameState, dtMs: number): void {
  const noDestructiblesLeft = !state.tiles.includes(TileType.Destructible);
  if (!state.suddenDeathActive && (noDestructiblesLeft || state.remainingMs <= SUDDEN_DEATH_START_MS)) {
    state.suddenDeathActive = true;
    state.suddenDeathNextStepMs = 0;
  }

  // Tick existing falling warnings
  for (let i = state.fallingWarnings.length - 1; i >= 0; i--) {
    const w = state.fallingWarnings[i]!;
    w.remainingMs -= dtMs;
    if (w.remainingMs <= 0) {
      state.fallingWarnings.splice(i, 1);
      setTile(state, w.tx, w.ty, TileType.SuddenDeath);
      state.events.push({ type: "sudden_death_drop", tx: w.tx, ty: w.ty });

      // Remove bombs/powerups/flames in crushed cell
      for (let bi = state.bombs.length - 1; bi >= 0; bi--) {
        const b = state.bombs[bi]!;
        if (b.tx === w.tx && b.ty === w.ty) {
          const owner = state.players.find((p) => p.id === b.ownerId);
          if (owner && owner.activeBombs > 0) owner.activeBombs--;
          state.bombs.splice(bi, 1);
        }
      }
      state.powerups = state.powerups.filter((pu) => !(pu.tx === w.tx && pu.ty === w.ty));

      // Crush any player inside the cell (bypasses shield)
      for (const p of state.players) {
        if (!p.alive) continue;
        if (Math.floor(p.x) === w.tx && Math.floor(p.y) === w.ty) {
          p.hp = 0;
          p.alive = false;
          state.events.push({ type: "player_eliminated", tx: w.tx, ty: w.ty, playerId: p.id, killerId: null });
        }
      }
    }
  }

  if (!state.suddenDeathActive) return;

  state.suddenDeathNextStepMs -= dtMs;
  const maxRings = Math.floor((Math.min(state.width, state.height) - 3) / 2);
  if (state.suddenDeathNextStepMs <= 0 && state.suddenDeathRing < maxRings) {
    state.suddenDeathNextStepMs = SUDDEN_DEATH_RING_INTERVAL_MS;
    const cells = getRingCells(state.width, state.height, state.suddenDeathRing++);
    for (const cell of cells) {
      const t = getTile(state, cell.tx, cell.ty);
      if (t !== TileType.Wall && t !== TileType.SuddenDeath) {
        state.fallingWarnings.push({
          tx: cell.tx,
          ty: cell.ty,
          remainingMs: SUDDEN_DEATH_TELEGRAPH_MS,
        });
      }
    }
  }
}

export function computeScoreboard(state: GameState): ScoreEntry[] {
  const entries = state.players.map((p) => {
    const survivedSec = Math.floor(p.survivedMs / 1000);
    const winBonus = state.winnerId === p.id ? SCORE_WIN_BONUS : 0;
    const totalScore =
      p.kills * SCORE_PER_KILL +
      p.blocksDestroyed * SCORE_PER_BLOCK +
      survivedSec * SCORE_PER_SURVIVAL_SEC +
      p.bonusScore +
      winBonus;

    return {
      playerId: p.id,
      name: p.name,
      characterId: p.characterId,
      slotIndex: p.slotIndex,
      ringColor: p.ringColor,
      isBot: p.isBot,
      alive: p.alive,
      kills: p.kills,
      blocksDestroyed: p.blocksDestroyed,
      survivedSec,
      winBonus,
      totalScore,
      rank: 1,
    };
  });

  entries.sort((a, b) => {
    if (state.winnerId !== null) {
      if (a.playerId === state.winnerId) return -1;
      if (b.playerId === state.winnerId) return 1;
    }
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return b.kills - a.kills;
  });

  entries.forEach((e, i) => {
    e.rank = i + 1;
  });
  return entries;
}

export function stepGameState(
  state: GameState,
  inputsByPlayerId: Record<string, PlayerInput | undefined>,
  dt: number
): void {
  state.events = [];
  state.tick++;
  const dtMs = dt * 1000;

  if (state.phase === "finished") return;

  if (state.phase === "countdown") {
    const prevSec = Math.ceil(state.countdownMs / 1000);
    state.countdownMs = Math.max(0, state.countdownMs - dtMs);
    const nextSec = Math.ceil(state.countdownMs / 1000);
    if (nextSec < prevSec && nextSec > 0) {
      state.events.push({ type: "countdown", value: nextSec });
    }
    if (state.countdownMs <= 0) {
      state.phase = "playing";
      state.events.push({ type: "countdown", value: 0 });
    }
    return;
  }

  if (state.phase === "finishing") {
    state.finishHoldMs -= dtMs;
    // Keep flames & particles ticking visually during finish hold
    for (let i = state.flames.length - 1; i >= 0; i--) {
      state.flames[i]!.remainingMs -= dtMs;
      if (state.flames[i]!.remainingMs <= 0) state.flames.splice(i, 1);
    }
    if (state.finishHoldMs <= 0) {
      const alivePlayers = state.players.filter((p) => p.alive);
      state.winnerId = alivePlayers.length === 1 ? alivePlayers[0]!.id : null;
      state.scoreboard = computeScoreboard(state);
      state.phase = "finished";
    }
    return;
  }

  // Active playing phase
  state.remainingMs = Math.max(0, state.remainingMs - dtMs);

  // 1. Player inputs, movement, bomb placement
  for (const player of state.players) {
    if (!player.alive) continue;
    player.survivedMs += dtMs;
    if (player.invulnMs > 0) {
      player.invulnMs = Math.max(0, player.invulnMs - dtMs);
    }

    const input = inputsByPlayerId[player.id];
    if (input) {
      if (input.seq > player.lastProcessedInputSeq) {
        player.lastProcessedInputSeq = input.seq;
      }
      movePlayerWithCornerSlide(state, player, input.moveX, input.moveY, dt);

      if (input.placeBomb) {
        const tx = Math.floor(player.x);
        const ty = Math.floor(player.y);
        const existingBomb = bombAtTile(state, tx, ty);
        if (existingBomb && player.hasKick && BOMB_FUSE_MS - existingBomb.fuseMs >= BOMB_TOSS_MIN_AGE_MS) {
          tryTossBomb(state, player, existingBomb);
        } else if (
          !existingBomb &&
          player.activeBombs < player.maxBombs &&
          !isSolidTile(getTile(state, tx, ty))
        ) {
          const overlappingIds = state.players
            .filter((p) => p.alive && Math.hypot(p.x - (tx + 0.5), p.y - (ty + 0.5)) < 0.48)
            .map((p) => p.id);

          state.bombs.push({
            id: `b_${state.tick}_${tx}_${ty}_${player.id}`,
            ownerId: player.id,
            tx,
            ty,
            x: tx + 0.5,
            y: ty + 0.5,
            range: player.fireRange,
            fuseMs: BOMB_FUSE_MS,
            slideDx: 0,
            slideDy: 0,
            passThroughIds: overlappingIds.includes(player.id) ? overlappingIds : [...overlappingIds, player.id],
          });
          player.activeBombs++;
          state.events.push({ type: "bomb_placed", tx, ty, playerId: player.id });
        }
      }
    } else {
      player.moving = false;
    }
  }

  // 2. Sliding bombs
  updateSlidingBombs(state, dt);

  // 3. Bomb fuses & 0.5s domino chain trigger on existing flames
  const toDetonate: string[] = [];
  for (const bomb of state.bombs) {
    if (bomb.tossDurationMs) {
      bomb.fuseMs = Math.max(200, bomb.fuseMs - dtMs);
      continue;
    }
    bomb.fuseMs -= dtMs;
    const onFlame = state.flames.some((f) => f.tx === bomb.tx && f.ty === bomb.ty);
    if (onFlame && bomb.fuseMs > 0 && !bomb.chainTriggered) {
      bomb.chainTriggered = true;
      bomb.fuseMs = Math.min(bomb.fuseMs, BOMB_CHAIN_DELAY_MS);
    }
    if (bomb.fuseMs <= 0) {
      toDetonate.push(bomb.id);
    }
  }
  if (toDetonate.length > 0) {
    detonateBombs(state, toDetonate);
  }

  // 4. Flames tick & damage players / burn exposed floor powerups
  for (let i = state.flames.length - 1; i >= 0; i--) {
    const f = state.flames[i]!;
    f.remainingMs -= dtMs;
    if (f.remainingMs <= 0) {
      state.flames.splice(i, 1);
    }
  }

  // Burn exposed powerups (ignore powerups still immune from the explosion that uncovered them)
  state.powerups = state.powerups.filter((pu) => {
    if (state.tick <= pu.immuneUntilTick) return true;
    return !state.flames.some((f) => f.tx === pu.tx && f.ty === pu.ty);
  });

  // Check player-flame collision
  for (const player of state.players) {
    if (!player.alive || player.invulnMs > 0) continue;
    const ptx = Math.floor(player.x);
    const pty = Math.floor(player.y);
    const hitFlame = state.flames.find(
      (f) => f.tx === ptx && f.ty === pty
    );
    if (hitFlame) {
      if (player.hasShield) {
        player.hasShield = false;
        player.invulnMs = SHIELD_IFRAMES_MS;
        state.events.push({ type: "shield_break", tx: ptx, ty: pty, playerId: player.id });
      } else {
        player.hp = Math.max(0, player.hp - 1);
        if (player.hp > 0) {
          player.invulnMs = DAMAGE_IFRAMES_MS;
          state.events.push({ type: "player_damaged", tx: ptx, ty: pty, playerId: player.id, hpLeft: player.hp });
        } else {
          player.alive = false;
          player.moving = false;
          const killerId = hitFlame.ownerId !== player.id ? hitFlame.ownerId : null;
          if (killerId) {
            const killer = state.players.find((p) => p.id === killerId);
            if (killer) killer.kills++;
          }
          state.events.push({ type: "player_eliminated", tx: ptx, ty: pty, playerId: player.id, killerId });
        }
      }
    }
  }

  // 5. Powerup pickups
  for (const player of state.players) {
    if (!player.alive) continue;
    const ptx = Math.floor(player.x);
    const pty = Math.floor(player.y);
    for (let i = state.powerups.length - 1; i >= 0; i--) {
      const pu = state.powerups[i]!;
      if (pu.tx === ptx && pu.ty === pty) {
        const upgraded = applyPowerup(player, pu.type);
        if (!upgraded) {
          player.bonusScore += POWERUP_BONUS_SCORE;
        }
        state.powerups.splice(i, 1);
        state.events.push({
          type: "powerup_pickup",
          tx: ptx,
          ty: pty,
          playerId: player.id,
          powerup: pu.type,
          bonus: !upgraded,
        });
      }
    }
  }

  // 6. Sudden Death
  updateSuddenDeath(state, dtMs);

  // 7. Match end check
  const alivePlayers = state.players.filter((p) => p.alive);
  const aliveCount = alivePlayers.length;
  const humansPresent = state.players.some((p) => !p.isBot);
  const aliveHumans = alivePlayers.filter((p) => !p.isBot).length;

  if (state.endOnHumanDeath && humansPresent && aliveHumans === 0) {
    state.phase = "finishing";
    state.finishHoldMs = MATCH_FINISH_HOLD_MS;
  } else if (aliveCount <= 1 || state.remainingMs <= 0) {
    if (state.remainingMs <= 0 && aliveCount > 1) {
      // Time expired with multiple survivors -> draw or highest score
      state.winnerId = null;
      state.scoreboard = computeScoreboard(state);
      state.phase = "finished";
    } else {
      state.phase = "finishing";
      state.finishHoldMs = MATCH_FINISH_HOLD_MS;
    }
  }
}
