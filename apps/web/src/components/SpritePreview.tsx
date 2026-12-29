import { useEffect, useRef } from "react";

interface SpritePreviewProps {
  characterId: string;
  mode?: "walk" | "idle" | "victory" | "defeat";
  size?: number;
}

export function SpritePreview({ characterId, mode = "walk", size = 56 }: SpritePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    const canvas0 = canvasRef.current;
    if (canvas0) {
      const ctx0 = canvas0.getContext("2d");
      ctx0?.clearRect(0, 0, size, size);
    }
    const img = new Image();
    const isEmote = mode === "victory" || mode === "defeat";
    const src = isEmote
      ? `/assets/characters/${characterId}/emotes.png`
      : `/assets/characters/${characterId}/${mode}.png`;

    const frameCount = isEmote ? 4 : 8;
    const fps = mode === "idle" ? 5 : isEmote ? 6 : 9;
    const rowY = mode === "defeat" ? 64 : 0;
    const t0 = performance.now();

    const drawFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas && img.complete && img.naturalWidth > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, size, size);
          const frame = Math.floor(((now - t0) / 1000) * fps) % frameCount;
          ctx.drawImage(img, frame * 64, rowY, 64, 64, 0, 0, size, size);
        }
      }
    };

    img.onload = () => {
      if (alive) drawFrame(performance.now());
    };
    img.src = src;

    const draw = (now: number) => {
      if (!alive) return;
      drawFrame(now);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [characterId, mode, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className="pixelated"
      style={{ width: size, height: size, display: "block" }}
    />
  );
}
