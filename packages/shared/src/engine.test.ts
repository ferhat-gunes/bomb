import { describe, expect, it } from "vitest";
import {
  BOMB_FUSE_MS,
  FIXED_DT,
  MAP_CONFIGS,
  SUDDEN_DEATH_START_MS,
  SUDDEN_DEATH_TELEGRAPH_MS,
  TileType,
  computeBotInput,
  createBotMemory,
  createMatchState,
  generateMap,
  getSpawnCorners,
  stepGameState,
  tileIndex,
} from "./index.js";

describe("BOMB Core Mechanics", () => {
  it("generates all 3 maps with exact dimensions and 2-tile L-shaped safe spawn zones", () => {
    for (const mapId of ["classic", "castle", "volcanic"] as const) {
      const cfg = MAP_CONFIGS[mapId];
      const m = generateMap(mapId, 12345);
      expect(m.width).toBe(cfg.width);
      expect(m.height).toBe(cfg.height);
      expect(m.tiles.length).toBe(cfg.width * cfg.height);

      for (const c of getSpawnCorners(m.width, m.height)) {
        expect(m.tiles[tileIndex(c.tx, c.ty, m.width)]).toBe(TileType.Floor);
        const hNeighbor = c.tx === 1 ? 2 : c.tx - 1;
        const vNeighbor = c.ty === 1 ? 2 : c.ty - 1;
        expect(m.tiles[tileIndex(hNeighbor, c.ty, m.width)]).toBe(TileType.Floor);
        expect(m.tiles[tileIndex(c.tx, vNeighbor, m.width)]).toBe(TileType.Floor);
      }
    }
  });

  it("supports corner sliding smoothly around a pillar edge", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 1,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    const p1 = state.players[0]!;
    // Pillar at (2, 2). Place p1 at (1.5, 2.25) — slightly below pillar, pressing RIGHT (E)
    // Open corridor is at row y = 1 (center 1.5) or y = 3 (center 3.5); let's test (1.5, 1.8) pressing RIGHT
    // Pillar (2,2) blocks y in [2,3]; p1 radius 0.34 at y=1.78 overlaps (2,2) slightly, should slide UP toward 1.5!
    p1.x = 1.64;
    p1.y = 1.78;
    const startY = p1.y;
    for (let i = 0; i < 10; i++) {
      stepGameState(state, { p1: { seq: i + 1, moveX: 1, moveY: 0, placeBomb: false } }, FIXED_DT);
    }
    expect(p1.y).toBeLessThan(startY);
  });

  it("allows walking off a newly placed bomb, then blocks re-entry", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 2,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    const p1 = state.players[0]!;
    // Drop bomb at (1, 1)
    stepGameState(state, { p1: { seq: 1, moveX: 0, moveY: 0, placeBomb: true } }, FIXED_DT);
    expect(state.bombs.length).toBe(1);
    expect(state.bombs[0]!.passThroughIds).toContain("p1");

    // Walk east off tile (1,1) into (2,1)
    for (let i = 0; i < 30; i++) {
      stepGameState(state, { p1: { seq: i + 2, moveX: 1, moveY: 0, placeBomb: false } }, FIXED_DT);
    }
    expect(p1.x).toBeGreaterThan(2.15);
    expect(state.bombs[0]!.passThroughIds).not.toContain("p1");

    // Try walking back left into bomb at (1.5, 1.5) -> should be blocked around x >= 2.12
    for (let i = 0; i < 20; i++) {
      stepGameState(state, { p1: { seq: i + 40, moveX: -1, moveY: 0, placeBomb: false } }, FIXED_DT);
    }
    expect(p1.x).toBeGreaterThanOrEqual(2.08);
  });

  it("preserves powerups dropped from destroyed blocks across the entire explosion", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 10,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    // Force a row of destructible blocks around (3,1)..(7,1) so at least 1 drops a powerup
    for (let x = 3; x <= 7; x++) {
      state.tiles[tileIndex(x, 1, state.width)] = TileType.Destructible;
      state.bombs.push({
        id: `b_${x}`,
        ownerId: "p1",
        tx: x - 1,
        ty: 1,
        x: x - 0.5,
        y: 1.5,
        range: 1,
        fuseMs: 10,
        slideDx: 0,
        slideDy: 0,
        passThroughIds: [],
      });
    }
    // Step 45 ticks (> 520ms explosion duration)
    for (let i = 0; i < 45; i++) {
      stepGameState(state, {}, FIXED_DT);
    }
    expect(state.flames.length).toBe(0);
    expect(state.powerups.length).toBeGreaterThanOrEqual(1);
  });

  it("triggers 0.5s domino chain-reaction explosions without infinite recursion", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 3,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    // Place two bombs in row y=1: bomb A at (1,1) about to explode, bomb B at (2,1) with full fuse
    state.bombs.push(
      { id: "bA", ownerId: "p1", tx: 1, ty: 1, x: 1.5, y: 1.5, range: 2, fuseMs: 10, slideDx: 0, slideDy: 0, passThroughIds: [] },
      { id: "bB", ownerId: "p2", tx: 2, ty: 1, x: 2.5, y: 1.5, range: 2, fuseMs: BOMB_FUSE_MS, slideDx: 0, slideDy: 0, passThroughIds: [] }
    );
    state.players[0]!.activeBombs = 1;
    state.players[1]!.activeBombs = 1;

    stepGameState(state, {}, FIXED_DT);

    // Bomb A exploded; Bomb B should still be ticking with <= 500ms domino fuse
    expect(state.bombs.length).toBe(1);
    const bombB = state.bombs[0]!;
    expect(bombB.id).toBe("bB");
    expect(bombB.chainTriggered).toBe(true);
    expect(bombB.fuseMs).toBeLessThanOrEqual(500);

    // Advance 520ms -> Bomb B explodes with chain=true
    let chainExploded = false;
    for (let i = 0; i < 34; i++) {
      stepGameState(state, {}, FIXED_DT);
      if (state.events.some((e) => e.type === "bomb_exploded" && e.chain)) {
        chainExploded = true;
      }
    }
    expect(state.bombs.length).toBe(0);
    expect(chainExploded).toBe(true);
  });

  it("applies all 5 powerups including bomb kick and shield blast protection", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 4,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    const p1 = state.players[0]!;
    state.powerups.push(
      { id: "1", tx: 1, ty: 1, type: "bomb_up", spawnedTick: 0, immuneUntilTick: 0 },
      { id: "2", tx: 1, ty: 1, type: "fire_up", spawnedTick: 0, immuneUntilTick: 0 },
      { id: "3", tx: 1, ty: 1, type: "speed_up", spawnedTick: 0, immuneUntilTick: 0 },
      { id: "4", tx: 1, ty: 1, type: "kick", spawnedTick: 0, immuneUntilTick: 0 },
      { id: "5", tx: 1, ty: 1, type: "shield", spawnedTick: 0, immuneUntilTick: 0 }
    );

    stepGameState(state, {}, FIXED_DT);
    expect(p1.maxBombs).toBe(2);
    expect(p1.fireRange).toBe(4);
    expect(p1.speedTier).toBe(1);
    expect(p1.hasKick).toBe(true);
    expect(p1.hasShield).toBe(true);
    expect(p1.hp).toBe(3);

    // Test shield absorbs flame without losing HP
    state.flames.push({ tx: 1, ty: 1, part: "center", ownerId: "p2", remainingMs: 400, durationMs: 400 });
    stepGameState(state, {}, FIXED_DT);
    expect(p1.alive).toBe(true);
    expect(p1.hp).toBe(3);
    expect(p1.hasShield).toBe(false);
    expect(p1.invulnMs).toBeGreaterThan(0);

    // Test 3-hit HP system: 2 hits survive, 3rd hit eliminates
    p1.invulnMs = 0;
    stepGameState(state, {}, FIXED_DT);
    expect(p1.hp).toBe(2);
    expect(p1.alive).toBe(true);

    p1.invulnMs = 0;
    stepGameState(state, {}, FIXED_DT);
    expect(p1.hp).toBe(1);
    expect(p1.alive).toBe(true);

    p1.invulnMs = 0;
    stepGameState(state, {}, FIXED_DT);
    expect(p1.hp).toBe(0);
    expect(p1.alive).toBe(false);
    p1.alive = true;
    p1.hp = 3;
    p1.invulnMs = 0;
    state.phase = "playing";

    // Test bomb kick along row 1 (clear (2,1) and (3,1))
    state.tiles[tileIndex(2, 1, state.width)] = TileType.Floor;
    state.tiles[tileIndex(3, 1, state.width)] = TileType.Floor;
    state.flames = [];
    p1.x = 1.5;
    p1.y = 1.5;
    state.bombs.push({
      id: "kickB",
      ownerId: "p1",
      tx: 2,
      ty: 1,
      x: 2.5,
      y: 1.5,
      range: 2,
      fuseMs: BOMB_FUSE_MS,
      slideDx: 0,
      slideDy: 0,
      passThroughIds: [],
    });
    for (let i = 0; i < 15; i++) {
      stepGameState(state, { p1: { seq: i + 1, moveX: 1, moveY: 0, placeBomb: false } }, FIXED_DT);
    }
    expect(state.bombs[0]!.x).toBeGreaterThan(2.6);
  });

  it("runs ring-shrinking Sudden Death on final 30s or when all destructibles are gone", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 5,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    // Clear all destructibles while plenty of time remains -> triggers ring 0 shrink!
    for (let i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i] === TileType.Destructible) state.tiles[i] = TileType.Floor;
    }
    stepGameState(state, {}, FIXED_DT);
    expect(state.suddenDeathActive).toBe(true);
    expect(state.suddenDeathRing).toBe(1);
    expect(state.fallingWarnings.some((w) => w.tx === 1 && w.ty === 1)).toBe(true);

    // Advance past telegraph duration -> outer ring turns SuddenDeath & crushes p1 at (1,1)
    const ticks = Math.ceil(SUDDEN_DEATH_TELEGRAPH_MS / (FIXED_DT * 1000)) + 2;
    for (let i = 0; i < ticks; i++) {
      stepGameState(state, {}, FIXED_DT);
    }
    expect(state.tiles[tileIndex(1, 1, state.width)]).toBe(TileType.SuddenDeath);
    expect(state.players[0]!.alive).toBe(false);
  });

  it("awards +25 bonusScore when picking up duplicate or maxed powerups", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 12,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "Coral", characterId: "coral", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    const p1 = state.players[0]!;
    expect(p1.hasKick).toBe(true);
    state.powerups.push({ id: "dup_k", tx: 1, ty: 1, type: "kick", spawnedTick: 0, immuneUntilTick: 0 });
    stepGameState(state, {}, FIXED_DT);
    expect(p1.bonusScore).toBe(25);
    expect(state.events.some((e) => e.type === "powerup_pickup" && e.bonus)).toBe(true);
  });

  it("Bot AI escapes active bomb danger via BFS and avoids self-trapping", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 6,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "bot1", name: "Bot", characterId: "frost", isBot: true, botDifficulty: "hard" },
      ],
    });
    const bot = state.players[1]!;
    bot.x = 11.5;
    bot.y = 1.5;
    // Place bomb right at bot's feet (11, 1)
    state.bombs.push({
      id: "dangerB",
      ownerId: "p1",
      tx: 11,
      ty: 1,
      x: 11.5,
      y: 1.5,
      range: 2,
      fuseMs: BOMB_FUSE_MS,
      slideDx: 0,
      slideDy: 0,
      passThroughIds: ["bot1"],
    });
    const mem = createBotMemory();
    const input = computeBotInput(state, "bot1", mem);
    expect(input.placeBomb).toBe(false);
    expect(Math.abs(input.moveX) + Math.abs(input.moveY)).toBeGreaterThan(0);
  });

  it("initializes balanced per-character stats and ends bot match immediately on human death", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 7,
      skipCountdown: true,
      endOnHumanDeath: true,
      participants: [
        { id: "human", name: "Human", characterId: "steel", isBot: false },
        { id: "bot1", name: "Bot1", characterId: "frost", isBot: true, botDifficulty: "easy" },
        { id: "bot2", name: "Bot2", characterId: "blaze", isBot: true, botDifficulty: "easy" },
      ],
    });
    const human = state.players[0]!;
    const bot1 = state.players[1]!;
    const bot2 = state.players[2]!;
    expect(human.maxHp).toBe(5);
    expect(human.fireRange).toBe(1);
    expect(bot1.maxHp).toBe(2);
    expect(bot1.speedTier).toBe(2);
    expect(bot2.fireRange).toBe(3);

    // Eliminate human while both bots remain alive
    human.hp = 1;
    state.flames.push({
      tx: Math.floor(human.x),
      ty: Math.floor(human.y),
      part: "center",
      ownerId: "bot1",
      remainingMs: 300,
      durationMs: 500,
    });
    stepGameState(state, {}, FIXED_DT);
    expect(human.alive).toBe(false);
    expect(state.phase).toBe("finishing");

    // Advance through finishHoldMs -> finished with NO fake winner when 2 bots survive
    for (let i = 0; i < 80; i++) {
      stepGameState(state, {}, FIXED_DT);
    }
    expect(state.phase).toBe("finished");
    expect(state.winnerId).toBeNull();
  });

  it("supports late-turn corner assist when player slightly overshoots into pillar row", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 1,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "P1", characterId: "blaze", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    const p1 = state.players[0]!;
    // Pillar at (2, 2). Player overshot slightly into row 2 (y = 2.15), pressing RIGHT toward open row 1
    p1.x = 1.65;
    p1.y = 2.15;
    for (let i = 0; i < 20; i++) {
      stepGameState(state, { p1: { seq: i + 1, moveX: 1, moveY: 0, placeBomb: false } }, FIXED_DT);
    }
    expect(p1.y).toBeLessThan(2.0);
    expect(p1.x).toBeGreaterThan(1.85);
  });

  it("throws a bomb over walls/blocks when standing on it with Kick and pressing placeBomb", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 1,
      skipCountdown: true,
      participants: [
        { id: "p1", name: "Coral", characterId: "coral", isBot: false },
        { id: "p2", name: "P2", characterId: "frost", isBot: false },
      ],
    });
    const p1 = state.players[0]!;
    expect(p1.hasKick).toBe(true);
    p1.x = 1.5;
    p1.y = 1.5;
    p1.dir = "E";
    // Place a bomb on (1,1)
    stepGameState(state, { p1: { seq: 1, moveX: 0, moveY: 0, placeBomb: true } }, FIXED_DT);
    expect(state.bombs.length).toBe(1);
    // Block (2,1) with a destructible crate to verify bomb flies over it
    state.tiles[tileIndex(2, 1, state.width)] = TileType.Destructible;
    // Clear (4,1) so landing tile 3 tiles east is open floor
    state.tiles[tileIndex(4, 1, state.width)] = TileType.Floor;

    // Immediate press (< 180ms) must NOT toss the freshly placed bomb
    stepGameState(state, { p1: { seq: 2, moveX: 0, moveY: 0, placeBomb: true } }, FIXED_DT);
    const bomb = state.bombs[0]!;
    expect(bomb.tossDurationMs).toBeUndefined();

    // Advance 200ms (12 ticks), then press placeBomb again -> tosses east
    for (let i = 0; i < 12; i++) {
      stepGameState(state, {}, FIXED_DT);
    }
    stepGameState(state, { p1: { seq: 3, moveX: 0, moveY: 0, placeBomb: true } }, FIXED_DT);
    expect(bomb.tossDurationMs).toBeGreaterThan(0);

    // Advance past tossDurationMs (340ms ~= 22 ticks)
    for (let i = 0; i < 30; i++) {
      stepGameState(state, {}, FIXED_DT);
    }
    expect(bomb.tossDurationMs).toBeUndefined();
    expect(bomb.tx).toBeGreaterThanOrEqual(4);
    expect(bomb.ty).toBe(1);
  });

  it("anti-camping bot leaves a clear corner and patrols toward the opponent/center", () => {
    const state = createMatchState({
      mapId: "classic",
      seed: 9,
      skipCountdown: true,
      participants: [
        { id: "human", name: "H", characterId: "blaze", isBot: false },
        { id: "bot1", name: "B", characterId: "frost", isBot: true, botDifficulty: "medium" },
      ],
    });
    // Clear all destructible crates so bot has no adjacent crate to bomb
    for (let i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i] === TileType.Destructible) state.tiles[i] = TileType.Floor;
    }
    const human = state.players[0]!;
    const bot = state.players[1]!;
    human.x = 6.5;
    human.y = 5.5;
    bot.x = 11.5;
    bot.y = 1.5;
    const mem = createBotMemory();
    const input = computeBotInput(state, "bot1", mem);
    expect(Math.abs(input.moveX) + Math.abs(input.moveY)).toBeGreaterThan(0);
  });

  it("connects all 4 spawn corners on all 3 distinct map layouts", () => {
    for (const mapId of ["classic", "castle", "volcanic"] as const) {
      const m = generateMap(mapId, 42);
      const corners = getSpawnCorners(m.width, m.height);
      const start = corners[0]!;
      const visited = new Uint8Array(m.width * m.height);
      const queue: Array<{ tx: number; ty: number }> = [start];
      visited[tileIndex(start.tx, start.ty, m.width)] = 1;
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cur.tx + dx;
          const ny = cur.ty + dy;
          if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height) continue;
          const idx = tileIndex(nx, ny, m.width);
          if (visited[idx]) continue;
          if (m.tiles[idx] === TileType.Wall) continue;
          visited[idx] = 1;
          queue.push({ tx: nx, ty: ny });
        }
      }
      for (const c of corners) {
        expect(visited[tileIndex(c.tx, c.ty, m.width)]).toBe(1);
      }
    }
  });
});
