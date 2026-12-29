#!/usr/bin/env python3
"""Extract 3 map tilesets (1x5 -> five 64x64 PNGs each), animated bomb (256x64),
5 powerups (320x64), and PWA icons (192, 512, maskable-512) from NB3 raw sheets.

Uses #FF00FF chroma-key + despill + connected-component / grid slot cropping,
then nearest-neighbor / crisp majority quantization to exact 64x64 pixels with 0 semi-alpha.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
TILES_RAW = ROOT / "pixel_chars" / "tiles" / "raw"
PROPS_RAW = ROOT / "pixel_chars" / "props" / "raw"
TILES_OUT = ROOT / "apps" / "web" / "public" / "assets" / "tiles"
PROPS_OUT = ROOT / "apps" / "web" / "public" / "assets" / "props"
ICONS_OUT = ROOT / "apps" / "web" / "public" / "assets" / "icons"


def chroma_key_magenta(im: Image.Image) -> Image.Image:
    """Remove #FF00FF background cleanly with 0 semi-alpha pixels."""
    arr = np.array(im.convert("RGBA"), dtype=np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    # Strong magenta: high R and B, low G, and R/B close to each other
    is_mag = (r > 165) & (b > 165) & (g < 110) & (np.abs(r - b) < 75)
    # Despill 1px fringe adjacent to magenta
    arr[is_mag] = [0, 0, 0, 0]
    arr[~is_mag, 3] = 255
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def crop_and_fit_64(cell_rgba: Image.Image, fill_mode: str = "contain", pad: int = 2) -> Image.Image:
    """Crop to non-transparent bbox (for sprites) or resize whole tile (for square tiles) to 64x64 crisp RGBA."""
    if fill_mode == "tile":
        # Trim outer transparent margin if any, then resize to 64x64 NEAREST
        bbox = cell_rgba.getbbox()
        if bbox:
            cropped = cell_rgba.crop(bbox)
        else:
            cropped = cell_rgba
        res = cropped.resize((64, 64), Image.NEAREST)
        # Ensure opaque floor/wall tiles have no stray transparent corners
        arr = np.array(res)
        # Fill any transparent pixel with nearest/median opaque pixel
        alpha0 = arr[:, :, 3] == 0
        if alpha0.any() and (~alpha0).any():
            med = np.median(arr[~alpha0][:, :3], axis=0).astype(np.uint8)
            arr[alpha0, 0] = med[0]
            arr[alpha0, 1] = med[1]
            arr[alpha0, 2] = med[2]
        arr[:, :, 3] = 255
        return Image.fromarray(arr, "RGBA")

    # Sprite mode (bomb / powerups): trim bbox, center inside 64x64 with padding
    bbox = cell_rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    cropped = cell_rgba.crop(bbox)
    cw, ch = cropped.size
    target = 64 - pad * 2
    scale = min(target / cw, target / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.NEAREST)
    out = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    ox = (64 - nw) // 2
    oy = (64 - nh) // 2
    out.paste(resized, (ox, oy))
    # Enforce binary alpha (0 or 255)
    arr = np.array(out)
    arr[:, :, 3] = np.where(arr[:, :, 3] >= 128, 255, 0)
    return Image.fromarray(arr, "RGBA")


def split_row_by_gaps(im_rgba: Image.Image, expected: int) -> list[Image.Image]:
    """Split a 1-row image into `expected` sprites using vertical alpha projection, falling back to even grid."""
    arr = np.array(im_rgba)
    col_alpha = (arr[:, :, 3] > 0).sum(axis=0)
    h, w = arr.shape[:2]
    # Find contiguous x-segments where col_alpha > 2
    segments: list[tuple[int, int]] = []
    in_seg = False
    start = 0
    for x in range(w):
        if col_alpha[x] > 2 and not in_seg:
            in_seg = True
            start = x
        elif col_alpha[x] <= 2 and in_seg:
            if x - start > w * 0.04:
                segments.append((start, x))
            in_seg = False
    if in_seg and w - start > w * 0.04:
        segments.append((start, w))

    if len(segments) == expected:
        return [im_rgba.crop((x0, 0, x1, h)) for x0, x1 in segments]

    # Fallback: even column split
    slot_w = w / expected
    return [im_rgba.crop((int(round(i * slot_w)), 0, int(round((i + 1) * slot_w)), h)) for i in range(expected)]


def extract_tileset(theme: str, raw_name: str) -> None:
    src = TILES_RAW / raw_name
    im = chroma_key_magenta(Image.open(src))
    cells = split_row_by_gaps(im, 5)
    names = ["floor_a", "floor_b", "wall", "destructible", "sudden_death"]
    out_dir = TILES_OUT / theme
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, cell in zip(names, cells):
        tile = crop_and_fit_64(cell, fill_mode="tile")
        tile.save(out_dir / f"{name}.png")
    (out_dir / "tiles.json").write_text(
        json.dumps({"theme": theme, "tileSize": 64, "tiles": names}, indent=2),
        encoding="utf-8",
    )
    print(f"Extracted tileset '{theme}' -> {out_dir}")


def extract_props_and_icons() -> None:
    src = PROPS_RAW / "props_bomb_powerups.png"
    im = chroma_key_magenta(Image.open(src))
    w, h = im.size
    # Split horizontally into Top Row (bombs) and Bottom Row (powerups) using row alpha projection
    arr = np.array(im)
    row_alpha = (arr[:, :, 3] > 0).sum(axis=1)
    mid_search_start = int(h * 0.35)
    mid_search_end = int(h * 0.65)
    mid_y = mid_search_start + int(np.argmin(row_alpha[mid_search_start:mid_search_end]))

    top_row = im.crop((0, 0, w, mid_y))
    bot_row = im.crop((0, mid_y, w, h))

    top_cells = split_row_by_gaps(top_row, 5)
    bot_cells = split_row_by_gaps(bot_row, 5)

    PROPS_OUT.mkdir(parents=True, exist_ok=True)
    # Bomb 4-frame sheet (256x64)
    bomb_sheet = Image.new("RGBA", (256, 64), (0, 0, 0, 0))
    for i in range(4):
        f_img = crop_and_fit_64(top_cells[i], fill_mode="contain", pad=4)
        bomb_sheet.paste(f_img, (i * 64, 0))
    bomb_sheet.save(PROPS_OUT / "bomb.png")
    (PROPS_OUT / "bomb.json").write_text(
        json.dumps({"cell": [64, 64], "frames": 4, "fps": 8, "loop": True}, indent=2),
        encoding="utf-8",
    )

    # Powerups 5-icon sheet (320x64)
    powerup_names = ["bomb_up", "fire_up", "speed_up", "kick", "shield"]
    pow_sheet = Image.new("RGBA", (320, 64), (0, 0, 0, 0))
    for i in range(5):
        p_img = crop_and_fit_64(bot_cells[i], fill_mode="contain", pad=3)
        pow_sheet.paste(p_img, (i * 64, 0))
    pow_sheet.save(PROPS_OUT / "powerups.png")
    (PROPS_OUT / "powerups.json").write_text(
        json.dumps({"cell": [64, 64], "icons": powerup_names}, indent=2),
        encoding="utf-8",
    )
    print(f"Extracted bomb.png (256x64) and powerups.png (320x64) -> {PROPS_OUT}")

    # PWA Icons from top_cells[4] (emblem bomb)
    ICONS_OUT.mkdir(parents=True, exist_ok=True)
    emblem = crop_and_fit_64(top_cells[4], fill_mode="contain", pad=6)

    def make_pwa_icon(size: int, maskable: bool = False) -> Image.Image:
        bg = Image.new("RGBA", (size, size), (15, 23, 42, 255))  # #0F172A
        draw = ImageDraw.Draw(bg)
        # Subtle radial/framed pixel border
        border_c = (234, 88, 12, 255)
        pad = int(size * (0.14 if maskable else 0.06))
        if not maskable:
            draw.rectangle([4, 4, size - 5, size - 5], outline=border_c, width=max(4, size // 64))
        inner = size - pad * 2
        zoomed = emblem.resize((inner, inner), Image.NEAREST)
        bg.alpha_composite(zoomed, (pad, pad))
        return bg

    make_pwa_icon(192, False).save(ICONS_OUT / "icon-192.png")
    make_pwa_icon(512, False).save(ICONS_OUT / "icon-512.png")
    make_pwa_icon(512, True).save(ICONS_OUT / "icon-maskable-512.png")
    print(f"Generated PWA icons -> {ICONS_OUT}")


def main():
    extract_tileset("classic", "tiles_classic.png")
    extract_tileset("castle", "tiles_castle.png")
    extract_tileset("volcanic", "tiles_volcanic.png")
    extract_props_and_icons()


if __name__ == "__main__":
    main()
