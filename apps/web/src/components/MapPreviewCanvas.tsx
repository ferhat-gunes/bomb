import { useEffect, useRef } from "react";
import { MapId, TileType, generateMap, getSpawnCorners } from "@bomb/shared";
import { AssetAtlas } from "../game/assets.js";

interface MapPreviewCanvasProps {
  mapId: MapId;
  atlas: AssetAtlas;
  className?: string;
}

const PREVIEW_SEEDS: Record<MapId, number> = {
  classic: 101,
  castle: 202,
  volcanic: 303,
};

export function MapPreviewCanvas({ mapId, atlas, className }: MapPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const generated = generateMap(mapId, PREVIEW_SEEDS[mapId]);
  const cellPx = 16;
  const cw = generated.width * cellPx;
  const ch = generated.height * cellPx;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cw, ch);
    const tileset = atlas.tiles[mapId];

    for (let y = 0; y < generated.height; y++) {
      for (let x = 0; x < generated.width; x++) {
        const floorImg = (x + y) % 2 === 0 ? tileset.floorA : tileset.floorB;
        ctx.drawImage(floorImg, x * cellPx, y * cellPx, cellPx, cellPx);
        const t = generated.tiles[y * generated.width + x];
        if (t === TileType.Wall) {
          ctx.drawImage(tileset.wall, x * cellPx, y * cellPx, cellPx, cellPx);
        } else if (t === TileType.Destructible) {
          ctx.drawImage(tileset.destructible, x * cellPx, y * cellPx, cellPx, cellPx);
        } else if (y > 0) {
          const above = generated.tiles[(y - 1) * generated.width + x];
          if (above === TileType.Wall || above === TileType.Destructible) {
            ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
            ctx.fillRect(x * cellPx, y * cellPx, cellPx, 3);
          }
        }
      }
    }

    // Subtle corner spawn markers
    const corners = getSpawnCorners(generated.width, generated.height);
    const colors = ["#F59E0B", "#06B6D4", "#10B981", "#EC4899"];
    corners.forEach((c, idx) => {
      ctx.fillStyle = colors[idx % colors.length]!;
      ctx.fillRect(c.tx * cellPx + 4, c.ty * cellPx + 4, cellPx - 8, cellPx - 8);
    });
  }, [mapId, atlas, cw, ch, generated.height, generated.width, generated.tiles]);

  return <canvas ref={canvasRef} width={cw} height={ch} className={className} />;
}
