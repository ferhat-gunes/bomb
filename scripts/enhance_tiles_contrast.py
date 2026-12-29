"""Remaster existing 64x64 map tiles for unmistakable 3-tier Hue + Luminance contrast.
Zero API calls: works deterministically on local tile PNGs with one-time backup."""

from __future__ import annotations

import shutil
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TILES_DIR = ROOT / "apps" / "web" / "public" / "assets" / "tiles"
BACKUP_DIR = ROOT / "pixel_chars" / "_tiles_orig_backup"
CONTACT_PATH = ROOT / "pixel_chars" / "tiles_contrast_sheet.png"

THEMES = ("classic", "castle", "volcanic")
KINDS = ("floor_a", "floor_b", "wall", "destructible")


def backup_originals() -> None:
    if BACKUP_DIR.exists():
        return
    for theme in THEMES:
        dst = BACKUP_DIR / theme
        dst.mkdir(parents=True, exist_ok=True)
        for kind in KINDS:
            src = TILES_DIR / theme / f"{kind}.png"
            if src.exists():
                shutil.copy2(src, dst / f"{kind}.png")


def load_orig(theme: str, kind: str) -> np.ndarray:
    src = BACKUP_DIR / theme / f"{kind}.png"
    if not src.exists():
        src = TILES_DIR / theme / f"{kind}.png"
    im = Image.open(src).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    # Clean any stray magenta corner pixels
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    magenta = (r > 180) & (b > 180) & (g < 80)
    if np.any(magenta):
        arr[magenta, :3] = np.array([38.0, 44.0, 56.0], dtype=np.float32)
    return arr


def add_bevel(arr: np.ndarray, hi_rgb: tuple[int, int, int], lo_rgb: tuple[int, int, int], border_rgb: tuple[int, int, int]) -> np.ndarray:
    out = arr.copy()
    h, w, _ = out.shape
    # Outer 2px crisp dark border
    out[0:2, :, :3] = border_rgb
    out[h - 2:h, :, :3] = border_rgb
    out[:, 0:2, :3] = border_rgb
    out[:, w - 2:w, :3] = border_rgb
    # Inner 2px top/left highlight
    out[2:4, 2:w - 2, :3] = np.clip(out[2:4, 2:w - 2, :3] * 0.45 + np.array(hi_rgb) * 0.55, 0, 255)
    out[2:h - 2, 2:4, :3] = np.clip(out[2:h - 2, 2:4, :3] * 0.45 + np.array(hi_rgb) * 0.55, 0, 255)
    # Inner 3px bottom/right shadow lip
    out[h - 5:h - 2, 2:w - 2, :3] = np.clip(out[h - 5:h - 2, 2:w - 2, :3] * 0.45 + np.array(lo_rgb) * 0.55, 0, 255)
    out[2:h - 2, w - 5:w - 2, :3] = np.clip(out[2:h - 5, w - 5:w - 2, :3] * 0.45 + np.array(lo_rgb) * 0.55, 0, 255) if False else np.clip(out[2:h - 2, w - 5:w - 2, :3] * 0.45 + np.array(lo_rgb) * 0.55, 0, 255)
    return out


def process_classic(kind: str, arr: np.ndarray) -> np.ndarray:
    rgb = arr[..., :3]
    if kind in ("floor_a", "floor_b"):
        # Calm darker meadow-olive green turf; compress bright grey stones so walls pop
        lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        base = np.zeros_like(rgb)
        shift = -6.0 if kind == "floor_a" else 4.0
        base[..., 0] = lum * 0.42 + 12 + shift
        base[..., 1] = lum * 0.58 + 24 + shift
        base[..., 2] = lum * 0.30 + 8 + shift
        arr[..., :3] = np.clip(base, 0, 255)
        return arr
    if kind == "wall":
        # Cool bright blue-slate beveled granite pillar
        lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        out = arr.copy()
        out[..., 0] = np.clip(lum * 0.85 + 22, 0, 255)
        out[..., 1] = np.clip(lum * 0.95 + 32, 0, 255)
        out[..., 2] = np.clip(lum * 1.15 + 52, 0, 255)
        return add_bevel(out, (215, 232, 255), (30, 42, 68), (15, 23, 42))
    # destructible: warm vibrant terracotta-orange brick with crisp dark brown border
    out = arr.copy()
    out[..., 0] = np.clip(rgb[..., 0] * 1.18 + 18, 0, 255)
    out[..., 1] = np.clip(rgb[..., 1] * 0.86 + 4, 0, 255)
    out[..., 2] = np.clip(rgb[..., 2] * 0.58, 0, 255)
    return add_bevel(out, (255, 190, 130), (92, 34, 16), (48, 18, 8))


def process_castle(kind: str, arr: np.ndarray) -> np.ndarray:
    rgb = arr[..., :3]
    if kind in ("floor_a", "floor_b"):
        # Deep cool indigo-slate dungeon floor
        lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        shift = -4.0 if kind == "floor_a" else 5.0
        out = arr.copy()
        out[..., 0] = np.clip(lum * 0.44 + 10 + shift, 0, 255)
        out[..., 1] = np.clip(lum * 0.48 + 14 + shift, 0, 255)
        out[..., 2] = np.clip(lum * 0.68 + 28 + shift, 0, 255)
        return out
    if kind == "wall":
        # Bright warm ivory-silver fortress marble block
        lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        out = arr.copy()
        out[..., 0] = np.clip(lum * 1.25 + 48, 0, 255)
        out[..., 1] = np.clip(lum * 1.22 + 44, 0, 255)
        out[..., 2] = np.clip(lum * 1.12 + 34, 0, 255)
        return add_bevel(out, (250, 248, 238), (72, 68, 62), (24, 24, 34))
    # destructible: warm golden-oak wooden crate
    out = arr.copy()
    out[..., 0] = np.clip(rgb[..., 0] * 1.22 + 24, 0, 255)
    out[..., 1] = np.clip(rgb[..., 1] * 1.05 + 10, 0, 255)
    out[..., 2] = np.clip(rgb[..., 2] * 0.52, 0, 255)
    return add_bevel(out, (253, 214, 132), (82, 46, 14), (40, 22, 8))


def process_volcanic(kind: str, arr: np.ndarray) -> np.ndarray:
    rgb = arr[..., :3]
    if kind in ("floor_a", "floor_b"):
        # Clean deep obsidian-navy laboratory floor (suppress red glow noise)
        lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        shift = -3.0 if kind == "floor_a" else 5.0
        out = arr.copy()
        out[..., 0] = np.clip(lum * 0.35 + 12 + shift, 0, 255)
        out[..., 1] = np.clip(lum * 0.44 + 18 + shift, 0, 255)
        out[..., 2] = np.clip(lum * 0.58 + 30 + shift, 0, 255)
        return out
    if kind == "wall":
        # High-contrast bright titanium-steel armor block + vivid hazard corners
        lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        out = arr.copy()
        out[..., 0] = np.clip(lum * 1.35 + 52, 0, 255)
        out[..., 1] = np.clip(lum * 1.38 + 56, 0, 255)
        out[..., 2] = np.clip(lum * 1.45 + 64, 0, 255)
        # Preserve yellow hazard stripes by boosting yellow where R>G>B
        yellow_mask = (rgb[..., 0] > rgb[..., 2] + 25) & (rgb[..., 1] > rgb[..., 2] + 15)
        out[yellow_mask, 0] = np.clip(rgb[yellow_mask, 0] * 1.55 + 45, 0, 255)
        out[yellow_mask, 1] = np.clip(rgb[yellow_mask, 1] * 1.45 + 30, 0, 255)
        out[yellow_mask, 2] = np.clip(rgb[yellow_mask, 2] * 0.4, 0, 255)
        return add_bevel(out, (235, 245, 255), (42, 48, 62), (12, 16, 24))
    # destructible: fiery glowing orange-gold magma rock
    out = arr.copy()
    magma = (rgb[..., 0] > rgb[..., 2] + 30)
    out[..., 0] = np.clip(rgb[..., 0] * 1.25 + 16, 0, 255)
    out[..., 1] = np.clip(rgb[..., 1] * 0.92 + 6, 0, 255)
    out[..., 2] = np.clip(rgb[..., 2] * 0.45, 0, 255)
    out[magma, 0] = np.clip(rgb[magma, 0] * 1.35 + 35, 0, 255)
    out[magma, 1] = np.clip(rgb[magma, 1] * 1.2 + 20, 0, 255)
    return add_bevel(out, (255, 165, 64), (72, 24, 12), (34, 10, 8))


PROCESSORS = {
    "classic": process_classic,
    "castle": process_castle,
    "volcanic": process_volcanic,
}


def main() -> int:
    backup_originals()
    sheet = Image.new("RGBA", (4 * 64 + 3 * 8, 3 * 64 + 2 * 8), (10, 14, 26, 255))

    for r_idx, theme in enumerate(THEMES):
        proc = PROCESSORS[theme]
        for c_idx, kind in enumerate(KINDS):
            arr = load_orig(theme, kind)
            remastered = proc(kind, arr)
            im = Image.fromarray(np.clip(remastered, 0, 255).astype(np.uint8), mode="RGBA")
            out_path = TILES_DIR / theme / f"{kind}.png"
            im.save(out_path, "PNG", optimize=True)
            sheet.paste(im, (c_idx * 72, r_idx * 72))

    sheet.save(CONTACT_PATH, "PNG")
    print(f"Remastered 12 tiles and saved contact sheet -> {CONTACT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
