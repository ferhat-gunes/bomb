"""Build borderless 16-bit bomb-on-brick PWA icons directly from game assets (zero API calls)."""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
BRICK_PATH = ROOT / "apps" / "web" / "public" / "assets" / "tiles" / "classic" / "destructible.png"
BOMB_PATH = ROOT / "apps" / "web" / "public" / "assets" / "props" / "bomb.png"
OUT_DIR = ROOT / "apps" / "web" / "public" / "assets" / "icons"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def make_brick_bg(size: int, grid: int = 3) -> Image.Image:
    brick = Image.open(BRICK_PATH).convert("RGBA")
    tile_sz = max(1, size // grid + 2)
    brick_scaled = brick.resize((tile_sz, tile_sz), Image.Resampling.NEAREST)
    bg = Image.new("RGBA", (size, size))
    for gy in range(grid):
        for gx in range(grid):
            bg.paste(brick_scaled, (gx * tile_sz, gy * tile_sz))

    # Subtle edge vignette so the central bomb pops cleanly without any border/frame
    arr = np.array(bg, dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    cx, cy = size / 2.0, size / 2.0
    dist = np.sqrt(((xx - cx) / (size * 0.68)) ** 2 + ((yy - cy) / (size * 0.68)) ** 2)
    shade = np.clip(1.0 - 0.32 * (dist ** 1.6), 0.62, 1.0)[..., None]
    arr[..., :3] *= shade
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA")


def build_icon(size: int, bomb_ratio: float, out_name: str) -> None:
    bg = make_brick_bg(size, grid=3)
    sheet = Image.open(BOMB_PATH).convert("RGBA")
    bomb_frame = sheet.crop((0, 0, 64, 64))
    bbox = bomb_frame.getbbox()
    if bbox:
        bomb_frame = bomb_frame.crop(bbox)

    target_dim = round(size * bomb_ratio)
    scale = min(target_dim / bomb_frame.width, target_dim / bomb_frame.height)
    bw = max(1, round(bomb_frame.width * scale))
    bh = max(1, round(bomb_frame.height * scale))
    bomb_scaled = bomb_frame.resize((bw, bh), Image.Resampling.NEAREST)

    ox = (size - bw) // 2
    oy = (size - bh) // 2

    # Crisp dark drop shadow behind bomb so it lifts off the brick
    alpha = bomb_scaled.split()[3]
    shadow = Image.new("RGBA", (bw, bh), (10, 6, 4, 175))
    shadow.putalpha(alpha.point(lambda p: int(p * 0.68)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=max(2, size // 64)))
    bg.alpha_composite(shadow, (ox, oy + max(3, size // 42)))
    bg.alpha_composite(bomb_scaled, (ox, oy))

    out_path = OUT_DIR / out_name
    bg.save(out_path, "PNG", optimize=True)
    print(f"[ok] {out_name} -> {size}x{size} ({out_path.stat().st_size} bytes)")


def main() -> int:
    build_icon(180, 0.80, "icon-180.png")
    build_icon(192, 0.80, "icon-192.png")
    build_icon(512, 0.80, "icon-512.png")
    build_icon(512, 0.68, "icon-maskable-512.png")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
