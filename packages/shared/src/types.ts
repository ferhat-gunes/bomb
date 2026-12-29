export enum TileType {
  Floor = 0,
  Wall = 1,
  Destructible = 2,
  SuddenDeath = 3,
}

export type MapId = "classic" | "castle" | "volcanic";
export type Direction = "S" | "E" | "N" | "W";
export type PowerupType = "bomb_up" | "fire_up" | "speed_up" | "kick" | "shield";
export type BotDifficulty = "easy" | "medium" | "hard";
export type MatchPhase = "countdown" | "playing" | "finishing" | "finished";

export interface MapConfig {
  id: MapId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  destructibleDensity: number;
}

export interface PlayerInput {
  seq: number;
  moveX: number; // -1 | 0 | 1 (or normalized analog direction)
  moveY: number; // -1 | 0 | 1
  placeBomb: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  characterId: string;
  slotIndex: number; // 0..3
  ringColor: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  connected: boolean;
  x: number; // tile-space center (e.g. 1.5)
  y: number; // tile-space center (e.g. 1.5)
  dir: Direction;
  moving: boolean;
  alive: boolean;
  hp: number;
  maxHp: number;
  maxBombs: number;
  activeBombs: number;
  fireRange: number;
  speedTier: number;
  hasKick: boolean;
  hasShield: boolean;
  invulnMs: number;
  kills: number;
  blocksDestroyed: number;
  bonusScore: number;
  survivedMs: number;
  lastProcessedInputSeq: number;
}

export interface BombState {
  id: string;
  ownerId: string;
  tx: number; // integer tile x
  ty: number; // integer tile y
  x: number; // tile-space center (for sliding / thrown bombs)
  y: number;
  range: number;
  fuseMs: number;
  slideDx: number; // -1 | 0 | 1
  slideDy: number; // -1 | 0 | 1
  passThroughIds: string[];
  chainTriggered?: boolean;
  tossStartX?: number;
  tossStartY?: number;
  tossTargetX?: number;
  tossTargetY?: number;
  tossElapsedMs?: number;
  tossDurationMs?: number;
}

export type FlamePart = "center" | "arm_h" | "arm_v" | "tip_n" | "tip_s" | "tip_e" | "tip_w";

export interface FlameCell {
  tx: number;
  ty: number;
  part: FlamePart;
  ownerId: string;
  remainingMs: number;
  durationMs: number;
}

export interface PowerupItem {
  id: string;
  tx: number;
  ty: number;
  type: PowerupType;
  spawnedTick: number;
  immuneUntilTick: number;
}

export interface FallingBlockWarning {
  tx: number;
  ty: number;
  remainingMs: number;
}

export type GameEvent =
  | { type: "countdown"; value: number } // 3, 2, 1, 0 (GO)
  | { type: "bomb_placed"; tx: number; ty: number; playerId: string }
  | { type: "bomb_exploded"; tx: number; ty: number; chain: boolean; maxRange: number }
  | { type: "bomb_kicked"; tx: number; ty: number; playerId: string }
  | { type: "block_destroyed"; tx: number; ty: number; playerId: string }
  | { type: "powerup_pickup"; tx: number; ty: number; playerId: string; powerup: PowerupType; bonus?: boolean }
  | { type: "shield_break"; tx: number; ty: number; playerId: string }
  | { type: "player_damaged"; tx: number; ty: number; playerId: string; hpLeft: number }
  | { type: "player_eliminated"; tx: number; ty: number; playerId: string; killerId: string | null }
  | { type: "sudden_death_drop"; tx: number; ty: number };

export interface ScoreEntry {
  playerId: string;
  name: string;
  characterId: string;
  slotIndex: number;
  ringColor: string;
  isBot: boolean;
  alive: boolean;
  kills: number;
  blocksDestroyed: number;
  survivedSec: number;
  winBonus: number;
  totalScore: number;
  rank: number;
}

export interface GameState {
  seed: number;
  mapId: MapId;
  width: number;
  height: number;
  tiles: TileType[];
  tick: number;
  phase: MatchPhase;
  countdownMs: number;
  remainingMs: number;
  finishHoldMs: number;
  suddenDeathActive: boolean;
  suddenDeathNextStepMs: number;
  suddenDeathIndex: number;
  suddenDeathRing: number;
  spiralOrder: Array<{ tx: number; ty: number }>;
  fallingWarnings: FallingBlockWarning[];
  players: PlayerState[];
  bombs: BombState[];
  flames: FlameCell[];
  powerups: PowerupItem[];
  events: GameEvent[];
  endOnHumanDeath?: boolean;
  winnerId: string | null; // null if draw
  scoreboard: ScoreEntry[];
}

// ============================================================================
// Multiplayer Lobby & Room Protocol (Phase 4 Durable Objects)
// ============================================================================

export interface LobbyRoomSummary {
  roomId: string;
  hostName: string;
  mapId: MapId;
  playerCount: number;
  maxPlayers: number;
  status: "waiting" | "playing";
  createdAt: number;
}

export interface LobbyPlayerSlot {
  playerId: string;
  name: string;
  characterId: string;
  slotIndex: number;
  ringColor: string;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface RoomState {
  roomId: string;
  hostId: string;
  mapId: MapId;
  fillBots: boolean;
  botDifficulty: BotDifficulty;
  status: "waiting" | "playing";
  players: LobbyPlayerSlot[];
  lastScoreboard: ScoreEntry[];
  lastWinnerId: string | null;
}

export type ClientToRoomMsg =
  | { type: "join"; name: string; characterId: string; token?: string }
  | { type: "leave" }
  | { type: "select_character"; characterId: string }
  | { type: "set_ready"; ready: boolean }
  | { type: "set_map"; mapId: MapId }
  | { type: "set_fill_bots"; fillBots: boolean; botDifficulty?: BotDifficulty }
  | { type: "start_match" }
  | { type: "rematch" }
  | { type: "input"; input: PlayerInput }
  | { type: "ping"; t: number };

export type RoomToClientMsg =
  | { type: "welcome"; playerId: string; token: string; room: RoomState }
  | { type: "room_state"; room: RoomState }
  | { type: "match_start"; state: GameState }
  | { type: "snapshot"; state: GameState }
  | { type: "match_end"; state: GameState }
  | { type: "pong"; t: number }
  | { type: "error"; message: string };

export type LobbyToClientMsg =
  | { type: "rooms"; rooms: LobbyRoomSummary[] };
