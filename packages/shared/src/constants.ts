export const TILE_SIZE = 64;
export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const SNAPSHOT_INTERVAL_TICKS = 3; // 20 Hz network broadcast

export const COUNTDOWN_DURATION_MS = 3000;
export const MATCH_DURATION_MS = 180_000; // 3 minutes
export const SUDDEN_DEATH_START_MS = 30_000; // final 30s
export const SUDDEN_DEATH_STEP_MS = 550;
export const SUDDEN_DEATH_RING_INTERVAL_MS = 5000;
export const SUDDEN_DEATH_TELEGRAPH_MS = 1400;
export const MATCH_FINISH_HOLD_MS = 1200;

export const BOMB_FUSE_MS = 2400;
export const BOMB_CHAIN_DELAY_MS = 500;
export const EXPLOSION_DURATION_MS = 520;
export const SHIELD_IFRAMES_MS = 1200;
export const DAMAGE_IFRAMES_MS = 1600;
export const INITIAL_PLAYER_HP = 3;

export const BASE_PLAYER_SPEED_TILES = 3.6;
export const SPEED_STEP_TILES = 0.45;
export const MAX_SPEED_TIER = 5;
export const KICK_SPEED_TILES_PER_SEC = 8.5;
export const BOMB_TOSS_DISTANCE_TILES = 3;
export const BOMB_TOSS_DURATION_MS = 340;
export const BOMB_TOSS_MIN_AGE_MS = 180;

export const INITIAL_MAX_BOMBS = 1;
export const INITIAL_FIRE_RANGE = 2;
export const MAX_BOMBS = 8;
export const MAX_RANGE = 8;

export const PLAYER_HITBOX_RADIUS = 0.29;
export const BOMB_COLLISION_RADIUS = 0.31;
export const CORNER_SLIDE_THRESHOLD = 0.52;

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
export const POWERUP_BONUS_SCORE = 25;

export const PLAYER_RING_COLORS = ["#F59E0B", "#06B6D4", "#10B981", "#EC4899"] as const;

export interface CharacterStats {
  hp: number;
  speedTier: number;
  maxBombs: number;
  fireRange: number;
  hasKick: boolean;
  hasShield: boolean;
  traitName: string;
}

export interface CharacterMeta {
  id: string;
  name: string;
  title: string;
  accent: string;
  secondary: string;
  stats: CharacterStats;
}

export const CHARACTERS: readonly CharacterMeta[] = [
  {
    id: "blaze",
    name: "Blaze",
    title: "Ateş Savaşçısı",
    accent: "#E63946",
    secondary: "#F4A261",
    stats: { hp: 3, speedTier: 0, maxBombs: 1, fireRange: 3, hasKick: false, hasShield: false, traitName: "Geniş Alev (+1 Menzil)" },
  },
  {
    id: "frost",
    name: "Frost",
    title: "Buz Ninjası",
    accent: "#38BDF8",
    secondary: "#E0F2FE",
    stats: { hp: 2, speedTier: 2, maxBombs: 1, fireRange: 2, hasKick: false, hasShield: false, traitName: "Buz Çevikliği (+2 Hız, 2 Can)" },
  },
  {
    id: "terra",
    name: "Terra",
    title: "Orman Kaşifi",
    accent: "#22C55E",
    secondary: "#A16207",
    stats: { hp: 4, speedTier: 0, maxBombs: 1, fireRange: 2, hasKick: false, hasShield: false, traitName: "Doğa Direnci (4 Can)" },
  },
  {
    id: "volt",
    name: "Volt",
    title: "Elektrik Mühendisi",
    accent: "#FACC15",
    secondary: "#0EA5E9",
    stats: { hp: 2, speedTier: 1, maxBombs: 2, fireRange: 2, hasKick: false, hasShield: false, traitName: "Çift Şarj (+1 Bomba, +1 Hız, 2 Can)" },
  },
  {
    id: "shadow",
    name: "Shadow",
    title: "Gölge Suikastçısı",
    accent: "#A855F7",
    secondary: "#3B0764",
    stats: { hp: 2, speedTier: 1, maxBombs: 1, fireRange: 3, hasKick: false, hasShield: false, traitName: "Gölge Darbesi (+1 Hız, +1 Menzil, 2 Can)" },
  },
  {
    id: "steel",
    name: "Steel",
    title: "Ağır Zırhlı Robot",
    accent: "#94A3B8",
    secondary: "#22D3EE",
    stats: { hp: 5, speedTier: 0, maxBombs: 1, fireRange: 1, hasKick: false, hasShield: false, traitName: "Titanyum Zırh (5 Can, 1 Menzil)" },
  },
  {
    id: "coral",
    name: "Coral",
    title: "Siber Patenci",
    accent: "#FB7185",
    secondary: "#FB923C",
    stats: { hp: 2, speedTier: 1, maxBombs: 1, fireRange: 2, hasKick: true, hasShield: false, traitName: "Siber Tekme (+1 Hız, Tekme, 2 Can)" },
  },
  {
    id: "ember",
    name: "Ember",
    title: "Retro Pilot",
    accent: "#F97316",
    secondary: "#FEF3C7",
    stats: { hp: 3, speedTier: 0, maxBombs: 2, fireRange: 2, hasKick: false, hasShield: false, traitName: "Çift Yük (+1 Bomba)" },
  },
  {
    id: "jade",
    name: "Jade",
    title: "Turkuaz Simyacı",
    accent: "#14B8A6",
    secondary: "#FDE047",
    stats: { hp: 3, speedTier: 0, maxBombs: 1, fireRange: 2, hasKick: false, hasShield: true, traitName: "Simya Bariyeri (Başlangıç Kalkanı)" },
  },
  {
    id: "nova",
    name: "Nova",
    title: "Uzay Gezgini",
    accent: "#F8FAFC",
    secondary: "#FBBF24",
    stats: { hp: 3, speedTier: 1, maxBombs: 1, fireRange: 2, hasKick: false, hasShield: false, traitName: "İyon İtici (+1 Hız)" },
  },
];

export function getCharacterMeta(characterId: string): CharacterMeta {
  return CHARACTERS.find((c) => c.id === characterId) ?? CHARACTERS[0]!;
}

export const RECONNECT_GRACE_MS = 10_000;
