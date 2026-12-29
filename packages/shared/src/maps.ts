import { MapConfig, MapId, TileType } from "./types.js";

export const MAP_CONFIGS: Record<MapId, MapConfig> = {
  classic: {
    id: "classic",
    name: "Klasik Arena",
    subtitle: "13×11 • Hızlı & Tempolu",
    width: 13,
    height: 11,
    destructibleDensity: 0.62,
  },
  castle: {
    id: "castle",
    name: "Orta Çağ Kalesi",
    subtitle: "19×15 • Koridor & Avlular",
    width: 19,
    height: 15,
    destructibleDensity: 0.64,
  },
  volcanic: {
    id: "volcanic",
    name: "Volkanik Laboratuvar",
    subtitle: "23×17 • Taktiksel & Büyük",
    width: 23,
    height: 17,
    destructibleDensity: 0.66,
  },
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSpawnCorners(width: number, height: number): Array<{ tx: number; ty: number }> {
  return [
    { tx: 1, ty: 1 },
    { tx: width - 2, ty: 1 },
    { tx: 1, ty: height - 2 },
    { tx: width - 2, ty: height - 2 },
  ];
}

export function isSpawnSafeCell(tx: number, ty: number, width: number, height: number): boolean {
  const corners = getSpawnCorners(width, height);
  for (const c of corners) {
    const dx = Math.abs(tx - c.tx);
    const dy = Math.abs(ty - c.ty);
    // 2-tile L-shape: corner itself + 1 horizontal + 1 vertical neighbor (manhattan <= 1)
    if (dx + dy <= 1) {
      return true;
    }
  }
  return false;
}

export function tileIndex(tx: number, ty: number, width: number): number {
  return ty * width + tx;
}

export function inBounds(tx: number, ty: number, width: number, height: number): boolean {
  return tx >= 0 && ty >= 0 && tx < width && ty < height;
}

export function generateMap(mapId: MapId, seed: number): { width: number; height: number; tiles: TileType[] } {
  const cfg = MAP_CONFIGS[mapId];
  const { width, height, destructibleDensity } = cfg;
  const rng = mulberry32(seed);
  const tiles = new Array<TileType>(width * height).fill(TileType.Floor);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = tileIndex(x, y, width);
      // Border walls
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        tiles[idx] = TileType.Wall;
        continue;
      }
      // Classic even-even grid pillars
      if (x % 2 === 0 && y % 2 === 0) {
        tiles[idx] = TileType.Wall;
        continue;
      }

      // Map-specific tactical pillars / open courtyards
      if (mapId === "castle") {
        // Open central courtyard (remove 2 center pillars) + corner gate pillars
        const cx = Math.floor(width / 2);
        const cy = Math.floor(height / 2);
        if (Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1) {
          tiles[idx] = TileType.Floor;
          continue;
        }
      } else if (mapId === "volcanic") {
        // Extra reactor choke pillars along mid-lanes (away from spawn corners)
        const cx = Math.floor(width / 2);
        const cy = Math.floor(height / 2);
        if ((x === cx && (y === 3 || y === height - 4)) || (y === cy && (x === 3 || x === width - 4))) {
          tiles[idx] = TileType.Wall;
          continue;
        }
      }

      if (isSpawnSafeCell(x, y, width, height)) {
        tiles[idx] = TileType.Floor;
        continue;
      }

      if (rng() < destructibleDensity) {
        tiles[idx] = TileType.Destructible;
      }
    }
  }

  return { width, height, tiles };
}

export function buildSpiralOrder(width: number, height: number): Array<{ tx: number; ty: number }> {
  const order: Array<{ tx: number; ty: number }> = [];
  let top = 1;
  let bottom = height - 2;
  let left = 1;
  let right = width - 2;

  while (top <= bottom && left <= right) {
    for (let x = left; x <= right; x++) order.push({ tx: x, ty: top });
    top++;
    for (let y = top; y <= bottom; y++) order.push({ tx: right, ty: y });
    right--;
    if (top <= bottom) {
      for (let x = right; x >= left; x--) order.push({ tx: x, ty: bottom });
      bottom--;
    }
    if (left <= right) {
      for (let y = bottom; y >= top; y--) order.push({ tx: left, ty: y });
      left++;
    }
  }
  return order;
}
