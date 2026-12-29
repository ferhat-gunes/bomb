import { MapConfig, MapId, TileType } from "./types.js";

export const MAP_CONFIGS: Record<MapId, MapConfig> = {
  classic: {
    id: "classic",
    name: "Klasik Arena",
    subtitle: "15×13 • Klasik Arena",
    width: 15,
    height: 13,
    destructibleDensity: 0.58,
  },
  castle: {
    id: "castle",
    name: "Orta Çağ Kalesi",
    subtitle: "21×17 • Kale Avlusu & Surlar",
    width: 21,
    height: 17,
    destructibleDensity: 0.58,
  },
  volcanic: {
    id: "volcanic",
    name: "Volkanik Laboratuvar",
    subtitle: "25×19 • Reaktör & Geçitler",
    width: 25,
    height: 19,
    destructibleDensity: 0.6,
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

function isIndestructibleWall(mapId: MapId, x: number, y: number, width: number, height: number): boolean {
  if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return true;
  if (isSpawnSafeCell(x, y, width, height)) return false;

  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);

  if (mapId === "classic") {
    if (Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1) return false;
    return x % 2 === 0 && y % 2 === 0;
  }

  if (mapId === "castle") {
    // Central royal courtyard framed by 4 corner gate towers (open N/S/E/W entrances)
    if (Math.abs(x - cx) <= 3 && Math.abs(y - cy) <= 2) {
      return Math.abs(x - cx) === 3 && Math.abs(y - cy) === 2;
    }
    // L-shaped corner bastions near each quadrant
    const lx = x < cx ? x : width - 1 - x;
    const ly = y < cy ? y : height - 1 - y;
    if ((lx === 3 && (ly === 2 || ly === 3)) || (ly === 3 && lx === 4)) return true;
    // 2-tile horizontal & vertical rampart bars along outer flanks
    if ((ly === 5 && (lx === 2 || lx === 3 || lx === 6 || lx === 7)) || (lx === 6 && (ly === 2 || ly === 6))) {
      return true;
    }
    // Sparse inner stone pillars outside courtyard
    return x % 4 === 0 && y % 4 === 0;
  }

  // Volcanic Lab: 3-tile steel bulkheads + broken-ring central reactor core
  const dx = Math.abs(x - cx);
  const dy = Math.abs(y - cy);
  // Broken-ring reactor core around center (open N/S/E/W gates)
  if ((dx === 2 || dx === 3) && dy === 2) return true;
  if (dx === 2 && dy === 1) return true;
  if (dx <= 1 && dy <= 1) return false;

  // Symmetric 3-tile horizontal & vertical containment bulkheads in quadrants
  const qx = x < cx ? x : width - 1 - x;
  const qy = y < cy ? y : height - 1 - y;
  if (qy === 2 && qx >= 4 && qx <= 6) return true; // 3-tile horizontal bar
  if (qx === 2 && qy >= 4 && qy <= 6) return true; // 3-tile vertical bar
  if (qy === 5 && qx >= 5 && qx <= 7) return true; // 3-tile mid-lane bulkhead
  if (qx === 8 && (qy === 3 || qy === 7)) return true;
  return false;
}

export function generateMap(mapId: MapId, seed: number): { width: number; height: number; tiles: TileType[] } {
  const cfg = MAP_CONFIGS[mapId];
  const { width, height, destructibleDensity } = cfg;
  const rng = mulberry32(seed);
  const tiles = new Array<TileType>(width * height).fill(TileType.Floor);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = tileIndex(x, y, width);
      if (isIndestructibleWall(mapId, x, y, width, height)) {
        tiles[idx] = TileType.Wall;
        continue;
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
