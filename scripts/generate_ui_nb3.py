"""Generate 16-bit pixel-art UI & scene assets for BOMB using strictly gemini-nano-banana-3."""

from __future__ import annotations

import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from generate_nb3_api import generate_image_nb3, DEFAULT_ENV_FILE  # noqa: E402
from extract_tiles_and_props import chroma_key_magenta  # noqa: E402

OUT_DIR = ROOT / "apps" / "web" / "public" / "assets" / "ui"
OUT_DIR.mkdir(parents=True, exist_ok=True)
RAW_DIR = ROOT / "pixel_chars" / "_ui_raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

ASSETS = [
    {
        "name": "bg_title.png",
        "aspect": "16:9",
        "resolution": "1K",
        "chroma": False,
        "prompt": (
            "16-bit SNES pixel art arcade game title screen backdrop, dramatic night-time bomb arena castle courtyard "
            "with glowing orange torches, stone pillars, dark indigo starry sky, subtle embers and smoke rising, "
            "clean dark center-left composition so UI buttons remain readable, crisp pixel art, no text, no letters, "
            "no characters, no watermark, authentic retro arcade palette."
        ),
    },
    {
        "name": "bg_lobby.png",
        "aspect": "16:9",
        "resolution": "1K",
        "chroma": False,
        "prompt": (
            "16-bit SNES pixel art multiplayer tavern / command room interior backdrop, warm lantern glow, wooden beams, "
            "stone archways, subtle strategic map table in background, dark moody atmospheric vignette so foreground UI "
            "panels stand out clearly, crisp pixel art, no text, no letters, no characters, no watermark."
        ),
    },
    {
        "name": "bg_select.png",
        "aspect": "16:9",
        "resolution": "1K",
        "chroma": False,
        "prompt": (
            "16-bit SNES pixel art hero selection stage backdrop, dark stone pedestal lit by warm golden spotlight from above, "
            "deep navy and charcoal dungeon wall background with subtle pixel banners, centered spotlight stage, "
            "clean uncluttered middle area for character preview, crisp pixel art, no text, no letters, no characters."
        ),
    },
    {
        "name": "ui_logo.png",
        "aspect": "16:9",
        "resolution": "1K",
        "chroma": True,
        "prompt": (
            "16-bit SNES arcade game title logo reading exactly 'BOMB' in bold chunky 3D pixel art lettering, "
            "fiery orange-to-gold gradient fill with thick black pixel outline and hard drop shadow, "
            "a cute round black cartoon bomb with a sparking lit fuse replacing or integrated with the letter O, "
            "centered on a completely flat solid pure magenta (#FF00FF) background, no scenery, no extra words, no watermark."
        ),
    },
    {
        "name": "map_classic.png",
        "aspect": "16:9",
        "resolution": "1K",
        "chroma": False,
        "prompt": (
            "16-bit SNES pixel art top-down game arena preview illustration of Classic Arena: "
            "lush green grassy courtyard tiles, sturdy grey stone pillars, destructible brown wooden crates and brick blocks, "
            "a black fuse bomb resting near crates, crisp pixel art, no text, no UI."
        ),
    },
    {
        "name": "map_castle.png",
        "aspect": "16:9",
        "resolution": "1K",
        "chroma": False,
        "prompt": (
            "16-bit SNES pixel art top-down game arena preview illustration of Medieval Castle: "
            "checkered slate dungeon floor tiles, mossy fortress stone walls, iron-banded chests and barrels, "
            "warm wall torchlight glow, crisp pixel art, no text, no UI."
        ),
    },
    {
        "name": "map_volcanic.png",
        "aspect": "16:9",
        "resolution": "1K",
        "chroma": False,
        "prompt": (
            "16-bit SNES pixel art top-down game arena preview illustration of Volcanic Lab: "
            "dark obsidian metal grid floor, glowing molten lava cracks, reinforced steel walls, orange hazard crates, "
            "dramatic magma glow, crisp pixel art, no text, no UI."
        ),
    },
]


def trim_transparent(im: Image.Image, pad: int = 4) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(im.width, bbox[2] + pad)
    y1 = min(im.height, bbox[3] + pad)
    return im.crop((x0, y0, x1, y1))


def main() -> int:
    for item in ASSETS:
        name = item["name"]
        out_path = OUT_DIR / name
        raw_path = RAW_DIR / name
        if out_path.exists() and out_path.stat().st_size > 10_000:
            print(f"[skip] {name} already exists ({out_path.stat().st_size} bytes)")
            continue
        print(f"[gen] {name} ({item['aspect']}, {item['resolution']})...")
        ok, msg = generate_image_nb3(
            prompt=item["prompt"],
            refs=[],
            aspect=item["aspect"],
            resolution=item["resolution"],
            out_path=raw_path,
            env_file=DEFAULT_ENV_FILE,
        )
        if not ok:
            print(f"[ERROR] {name}: {msg}")
            if "ALL_API_KEYS_EXHAUSTED" in msg or "42" in msg:
                return 42
            return 1

        im = Image.open(raw_path).convert("RGBA")
        if item["chroma"]:
            im = chroma_key_magenta(im)
            im = trim_transparent(im, pad=8)
            # Resize cleanly to pixel-friendly width 640 max while preserving aspect
            if im.width > 640:
                new_h = max(1, round(im.height * (640 / im.width)))
                im = im.resize((640, new_h), Image.Resampling.NEAREST)
        else:
            # Crisp 16-bit friendly 960x540 backdrop
            im = im.resize((960, 540), Image.Resampling.BILINEAR)
        im.save(out_path, "PNG", optimize=True)
        print(f"[ok] {name} -> {im.size[0]}x{im.size[1]} ({out_path.stat().st_size} bytes)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
