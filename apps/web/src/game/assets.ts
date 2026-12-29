import { CHARACTERS, MapId } from "@bomb/shared";

export interface CharacterSprites {
  walk: HTMLImageElement;
  idle: HTMLImageElement;
  emotes: HTMLImageElement;
}

export interface TilesetSprites {
  floorA: HTMLImageElement;
  floorB: HTMLImageElement;
  wall: HTMLImageElement;
  destructible: HTMLImageElement;
  suddenDeath: HTMLImageElement;
}

export interface AsepriteFrame {
  frame: { x: number; y: number; w: number; h: number };
  duration: number;
}

export interface AsepriteSheet {
  image: HTMLImageElement;
  frames: AsepriteFrame[];
  fps: number;
  pivot: [number, number];
}

export interface AssetAtlas {
  characters: Record<string, CharacterSprites>;
  tiles: Record<MapId, TilesetSprites>;
  bomb: HTMLImageElement;
  powerups: HTMLImageElement;
  explosionTiles: HTMLImageElement;
  fuseSpark: HTMLImageElement;
  fx: {
    blastImpact: AsepriteSheet;
    blockShatter: AsepriteSheet;
    pickupSparkle: AsepriteSheet;
    shieldLoop: AsepriteSheet;
    shieldBreak: AsepriteSheet;
    eliminationPoof: AsepriteSheet;
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadAseprite(baseName: string): Promise<AsepriteSheet> {
  const [image, json] = await Promise.all([
    loadImage(`/assets/fx/${baseName}.png`),
    fetch(`/assets/fx/${baseName}.json`).then((r) => r.json() as Promise<{
      frames: Record<string, AsepriteFrame> | AsepriteFrame[];
      meta?: { pixelfx?: { fps?: number; pivot?: [number, number] } };
    }>),
  ]);
  const frames = Array.isArray(json.frames) ? json.frames : Object.values(json.frames);
  const fps = json.meta?.pixelfx?.fps ?? 15;
  const pivot = json.meta?.pixelfx?.pivot ?? [32, 32];
  return { image, frames, fps, pivot };
}

let cachedAtlasPromise: Promise<AssetAtlas> | null = null;

export function loadAllAssets(onProgress?: (pct: number) => void): Promise<AssetAtlas> {
  if (cachedAtlasPromise) {
    onProgress?.(100);
    return cachedAtlasPromise;
  }

  cachedAtlasPromise = (async () => {
    let loaded = 0;
    const total = CHARACTERS.length * 3 + 3 * 5 + 4 + 6;
    const track = <T,>(p: Promise<T>): Promise<T> =>
      p.then((val) => {
        loaded++;
        onProgress?.(Math.min(100, Math.round((loaded / total) * 100)));
        return val;
      });

    const charEntries = await Promise.all(
      CHARACTERS.map(async (c) => {
        const [walk, idle, emotes] = await Promise.all([
          track(loadImage(`/assets/characters/${c.id}/walk.png`)),
          track(loadImage(`/assets/characters/${c.id}/idle.png`)),
          track(loadImage(`/assets/characters/${c.id}/emotes.png`)),
        ]);
        return [c.id, { walk, idle, emotes }] as const;
      })
    );

    const mapIds: MapId[] = ["classic", "castle", "volcanic"];
    const tileEntries = await Promise.all(
      mapIds.map(async (m) => {
        const [floorA, floorB, wall, destructible, suddenDeath] = await Promise.all([
          track(loadImage(`/assets/tiles/${m}/floor_a.png`)),
          track(loadImage(`/assets/tiles/${m}/floor_b.png`)),
          track(loadImage(`/assets/tiles/${m}/wall.png`)),
          track(loadImage(`/assets/tiles/${m}/destructible.png`)),
          track(loadImage(`/assets/tiles/${m}/sudden_death.png`)),
        ]);
        return [m, { floorA, floorB, wall, destructible, suddenDeath }] as const;
      })
    );

    const [
      bomb,
      powerups,
      explosionTiles,
      fuseSpark,
      blastImpact,
      blockShatter,
      pickupSparkle,
      shieldLoop,
      shieldBreak,
      eliminationPoof,
    ] = await Promise.all([
      track(loadImage("/assets/props/bomb.png")),
      track(loadImage("/assets/props/powerups.png")),
      track(loadImage("/assets/fx/explosion_tiles.png")),
      track(loadImage("/assets/fx/fuse_spark.png")),
      track(loadAseprite("blast_impact")),
      track(loadAseprite("block_shatter")),
      track(loadAseprite("pickup_sparkle")),
      track(loadAseprite("shield_loop")),
      track(loadAseprite("shield_break")),
      track(loadAseprite("elimination_poof")),
    ]);

    return {
      characters: Object.fromEntries(charEntries),
      tiles: Object.fromEntries(tileEntries) as Record<MapId, TilesetSprites>,
      bomb,
      powerups,
      explosionTiles,
      fuseSpark,
      fx: {
        blastImpact,
        blockShatter,
        pickupSparkle,
        shieldLoop,
        shieldBreak,
        eliminationPoof,
      },
    };
  })();

  return cachedAtlasPromise;
}
