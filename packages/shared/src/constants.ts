export const TILE_SIZE = 64;
export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const SNAPSHOT_INTERVAL_TICKS = 3; // 20 Hz network broadcast

export const COUNTDOWN_DURATION_MS = 3000;
export const MATCH_DURATION_MS = 180_000; // 3 minutes
export const SUDDEN_DEATH_START_MS = 30_000; // final 30s
export const SUDDEN_DEATH_STEP_MS = 550;
export const SUDDEN_DEATH_TELEGRAPH_MS = 900;
export const MATCH_FINISH_HOLD_MS = 1200;

export const BOMB_FUSE_MS = 2400;
export const EXPLOSION_DURATION_MS = 520;
export const SHIELD_IFRAMES_MS = 1200;
export const DAMAGE_IFRAMES_MS = 1600;
export const INITIAL_PLAYER_HP = 3;

export const BASE_PLAYER_SPEED_TILES = 3.6;
export const SPEED_STEP_TILES = 0.45;
export const MAX_SPEED_TIER = 5;
export const KICK_SPEED_TILES_PER_SEC = 7.5;

export const INITIAL_MAX_BOMBS = 1;
export const INITIAL_FIRE_RANGE = 2;
export const MAX_BOMBS = 8;
export const MAX_RANGE = 8;

export const PLAYER_HITBOX_RADIUS = 0.32;
export const BOMB_COLLISION_RADIUS = 0.30;
export const CORNER_SLIDE_THRESHOLD = 0.42;

export const POWERUP_DROP_CHANCE = 0.55;
export const POWERUP_WEIGHTS: ReadonlyArray<{ type: "bomb_up" | "fire_up" | "speed_up" | "kick" | "shield"; weight: number }> = [
  { type: "bomb_up", weight: 28 },
  { type: "fire_up", weight: 28 },
  { type: "speed_up", weight: 22 },
  { type: "kick", weight: 14 },
  { type: "shield", weight: 8 },
];

export const SCORE_PER_KILL = 100;
export const SCORE_PER_BLOCK = 10;
export const SCORE_PER_SURVIVAL_SEC = 2;
export const SCORE_WIN_BONUS = 250;

export const PLAYER_RING_COLORS = ["#F59E0B", "#06B6D4", "#10B981", "#EC4899"] as const;

export interface CharacterMeta {
  id: string;
  name: string;
  title: string;
  accent: string;
  secondary: string;
}

export const CHARACTERS: readonly CharacterMeta[] = [
  { id: "blaze", name: "Blaze", title: "Ateş Savaşçısı", accent: "#E63946", secondary: "#F4A261" },
  { id: "frost", name: "Frost", title: "Buz Ninjası", accent: "#38BDF8", secondary: "#E0F2FE" },
  { id: "terra", name: "Terra", title: "Orman Kaşifi", accent: "#22C55E", secondary: "#A16207" },
  { id: "volt", name: "Volt", title: "Elektrik Mühendisi", accent: "#FACC15", secondary: "#0EA5E9" },
  { id: "shadow", name: "Shadow", title: "Gölge Suikastçısı", accent: "#A855F7", secondary: "#3B0764" },
  { id: "steel", name: "Steel", title: "Ağır Zırhlı Robot", accent: "#94A3B8", secondary: "#22D3EE" },
  { id: "coral", name: "Coral", title: "Siber Patenci", accent: "#FB7185", secondary: "#FB923C" },
  { id: "ember", name: "Ember", title: "Retro Pilot", accent: "#F97316", secondary: "#FEF3C7" },
  { id: "jade", name: "Jade", title: "Turkuaz Simyacı", accent: "#14B8A6", secondary: "#FDE047" },
  { id: "nova", name: "Nova", title: "Uzay Gezgini", accent: "#F8FAFC", secondary: "#FBBF24" },
];

export const RECONNECT_GRACE_MS = 10_000;
