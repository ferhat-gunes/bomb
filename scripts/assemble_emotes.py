#!/usr/bin/env python3
"""Assemble a 2x4 extracted emote strip (8x 64x64 frames) into a 256x128 emotes.png + emotes.json + manifest.json."""
import argparse
import json
from pathlib import Path
from PIL import Image


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--strip", required=True, help="Input 512x64 extracted strip (8 frames: 0-3 victory, 4-7 defeat)")
    ap.add_argument("--out-dir", required=True, help="Output character directory (e.g. apps/web/public/assets/characters/blaze)")
    ap.add_argument("--char-id", required=True, help="Character ID (e.g. blaze)")
    ap.add_argument("--name", default="", help="Display name")
    args = ap.parse_args()

    strip = Image.open(args.strip).convert("RGBA")
    cell = 64
    out_img = Image.new("RGBA", (cell * 4, cell * 2), (0, 0, 0, 0))

    # Row 0: frames 0..3 -> victory
    for i in range(4):
        frame = strip.crop((i * cell, 0, (i + 1) * cell, cell))
        out_img.paste(frame, (i * cell, 0))

    # Row 1: frames 4..7 -> defeat
    for i in range(4):
        frame = strip.crop(((i + 4) * cell, 0, (i + 5) * cell, cell))
        out_img.paste(frame, (i * cell, cell))

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    emotes_png = out_dir / "emotes.png"
    out_img.save(emotes_png)

    emotes_meta = {
        "character": args.char_id,
        "cell": [cell, cell],
        "footY": 58,
        "animations": {
            "victory": {"row": 0, "frames": 4, "fps": 6, "loop": True},
            "defeat": {"row": 1, "frames": 4, "fps": 6, "loop": False},
        },
    }
    (out_dir / "emotes.json").write_text(json.dumps(emotes_meta, indent=2), encoding="utf-8")

    manifest = {
        "id": args.char_id,
        "name": args.name or args.char_id.capitalize(),
        "archetype": "studio_64",
        "perspective": "topdown4",
        "cell": [cell, cell],
        "footY": 58,
        "sheets": {
            "walk": {"file": "walk.png", "meta": "walk.meta.json", "rows": ["S", "E", "N", "W"], "frames": 8, "fps": 10},
            "idle": {"file": "idle.png", "meta": "idle.meta.json", "rows": ["S", "E", "N", "W"], "frames": 8, "fps": 5},
            "emotes": {"file": "emotes.png", "meta": "emotes.json", "rows": ["victory", "defeat"], "frames": 4, "fps": 6},
        },
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Assembled emotes -> {emotes_png} ({out_img.size}) and manifest.json")


if __name__ == "__main__":
    main()
