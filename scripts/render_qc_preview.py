#!/usr/bin/env python3
"""Render a 3x nearest-neighbor QC contact sheet for a character + compute residual magenta/alpha metrics."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw


def draw_checkerboard(w: int, h: int, sq: int = 8) -> Image.Image:
    bg = Image.new("RGBA", (w, h), (26, 28, 36, 255))
    draw = ImageDraw.Draw(bg)
    for y in range(0, h, sq):
        for x in range(0, w, sq):
            if ((x // sq) + (y // sq)) % 2 == 1:
                draw.rectangle([x, y, x + sq - 1, y + sq - 1], fill=(34, 37, 48, 255))
    return bg


def measure_magenta_halo(img: Image.Image) -> dict:
    px = list(img.get_flattened_data() if hasattr(img, "get_flattened_data") else img.getdata())
    opaque = 0
    semi = 0
    halo = 0
    for r, g, b, a in px:
        if a == 0:
            continue
        if a < 255:
            semi += 1
        opaque += 1
        # Strong magenta signature: high R and B, very low G
        if r > 180 and b > 180 and g < 80:
            halo += 1
    pct = (halo / opaque * 100.0) if opaque else 0.0
    return {"opaque_px": opaque, "semi_alpha_px": semi, "magenta_halo_px": halo, "magenta_halo_pct": round(pct, 3)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--char-dir", required=True, help="e.g. apps/web/public/assets/characters/blaze")
    ap.add_argument("--ref1", default="", help="Optional ref1 PNG path")
    ap.add_argument("--out", required=True, help="Output QC PNG path")
    ap.add_argument("--scale", type=int, default=3)
    args = ap.parse_args()

    char_dir = Path(args.char_dir)
    walk = Image.open(char_dir / "walk.png").convert("RGBA")
    idle = Image.open(char_dir / "idle.png").convert("RGBA")
    emotes = Image.open(char_dir / "emotes.png").convert("RGBA")

    metrics = {
        "walk": measure_magenta_halo(walk),
        "idle": measure_magenta_halo(idle),
        "emotes": measure_magenta_halo(emotes),
    }

    s = args.scale
    cell = 64 * s
    # Layout:
    # Header space + 4 rows walk (8 cols) + gap + 4 rows idle (8 cols) + gap + 2 rows emotes (4 cols) + ref1
    cols = 8
    pad = 12
    row_h = cell + 4
    total_w = cols * cell + pad * 2
    total_h = pad + (4 * row_h) + 16 + (4 * row_h) + 16 + (2 * row_h) + pad

    canvas = draw_checkerboard(total_w, total_h, sq=16)

    def paste_sheet(sheet: Image.Image, start_y: int, num_rows: int, num_cols: int):
        for r in range(num_rows):
            for c in range(num_cols):
                crop = sheet.crop((c * 64, r * 64, (c + 1) * 64, (r + 1) * 64))
                zoomed = crop.resize((cell, cell), Image.NEAREST)
                canvas.alpha_composite(zoomed, (pad + c * cell, start_y + r * row_h))

    y = pad
    paste_sheet(walk, y, 4, 8)
    y += 4 * row_h + 16
    paste_sheet(idle, y, 4, 8)
    y += 4 * row_h + 16
    paste_sheet(emotes, y, 2, 4)

    if args.ref1 and Path(args.ref1).exists():
        ref = Image.open(args.ref1).convert("RGBA").resize((cell * 2, cell * 2), Image.NEAREST)
        canvas.alpha_composite(ref, (pad + 5 * cell, y))

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path)
    print(json.dumps({"qc_preview": str(out_path), "metrics": metrics}, indent=2))


if __name__ == "__main__":
    main()
