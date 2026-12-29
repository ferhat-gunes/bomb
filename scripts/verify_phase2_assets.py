#!/usr/bin/env python3
"""Verify all Phase 2 assets (10 chars, 3 tilesets, bomb, powerups, 8 PixelFX, 3 PWA icons)
and render a combined Phase 2 roster/asset preview PNG.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "apps" / "web" / "public" / "assets"
PREVIEW_OUT = Path(r"C:\Users\Monster\.gemini\antigravity\brain\a11a2670-c387-4748-9c0b-091603c92296\phase2_roster_preview.png")


def check_img_clean(path: Path, expected_size: tuple[int, int] | None = None) -> dict:
    if not path.exists():
        raise FileNotFoundError(f"Missing asset: {path}")
    im = Image.open(path).convert("RGBA")
    if expected_size and im.size != expected_size:
        raise AssertionError(f"Size mismatch for {path}: got {im.size}, expected {expected_size}")
    px = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())
    opaque = sum(1 for _, _, _, a in px if a > 0)
    semi = sum(1 for _, _, _, a in px if 0 < a < 255)
    halo = sum(1 for r, g, b, a in px if a > 0 and r > 180 and b > 180 and g < 80)
    pct = round((halo / opaque * 100.0) if opaque else 0.0, 3)
    return {"size": list(im.size), "opaque_px": opaque, "semi_alpha_px": semi, "magenta_halo_pct": pct}


def main():
    catalog = json.loads((ASSETS / "characters" / "catalog.json").read_text(encoding="utf-8"))
    report = {"characters": {}, "tiles": {}, "props": {}, "fx": {}, "icons": {}}

    for c in catalog["characters"]:
        cid = c["id"]
        cdir = ASSETS / "characters" / cid
        report["characters"][cid] = {
            "walk": check_img_clean(cdir / "walk.png", (512, 256)),
            "idle": check_img_clean(cdir / "idle.png", (512, 256)),
            "emotes": check_img_clean(cdir / "emotes.png", (256, 128)),
        }
        for fn in ("walk.meta.json", "idle.meta.json", "emotes.json", "manifest.json"):
            if not (cdir / fn).exists():
                raise FileNotFoundError(f"Missing {cdir / fn}")

    for theme in ("classic", "castle", "volcanic"):
        tdir = ASSETS / "tiles" / theme
        report["tiles"][theme] = {}
        for tname in ("floor_a", "floor_b", "wall", "destructible", "sudden_death"):
            report["tiles"][theme][tname] = check_img_clean(tdir / f"{tname}.png", (64, 64))
        if not (tdir / "tiles.json").exists():
            raise FileNotFoundError(f"Missing {tdir / 'tiles.json'}")

    report["props"]["bomb"] = check_img_clean(ASSETS / "props" / "bomb.png", (256, 64))
    report["props"]["powerups"] = check_img_clean(ASSETS / "props" / "powerups.png", (320, 64))

    fx_manifest = json.loads((ASSETS / "fx" / "manifest.json").read_text(encoding="utf-8"))
    for fx_id, info in fx_manifest["effects"].items():
        p = ASSETS / "fx" / info["image"]
        if not p.exists():
            raise FileNotFoundError(f"Missing FX: {p}")
        im = Image.open(p)
        report["fx"][fx_id] = {"size": list(im.size)}

    for icon_name, sz in (("icon-192.png", (192, 192)), ("icon-512.png", (512, 512)), ("icon-maskable-512.png", (512, 512))):
        report["icons"][icon_name] = check_img_clean(ASSETS / "icons" / icon_name, sz)

    # Render combined preview (2x scale for crispness)
    W, H = 1280, 640
    canvas = Image.new("RGBA", (W, H), (18, 22, 34, 255))
    draw = ImageDraw.Draw(canvas)

    # Row 1: 10 characters (2x = 128x128 each, 2 rows of 5 or 1 row of 10 -> 10*128 = 1280!)
    for i, c in enumerate(catalog["characters"]):
        cid = c["id"]
        walk = Image.open(ASSETS / "characters" / cid / "walk.png").convert("RGBA")
        f0 = walk.crop((0, 0, 64, 64)).resize((128, 128), Image.NEAREST)
        canvas.alpha_composite(f0, (i * 128, 16))
        draw.text((i * 128 + 16, 150), c["name"], fill=(248, 250, 252, 255))

    # Row 2: 3 map tilesets (5 tiles x 64px each = 320px wide each)
    for ti, theme in enumerate(("classic", "castle", "volcanic")):
        bx = 24 + ti * 416
        by = 190
        draw.text((bx, by - 18), theme.upper(), fill=(250, 204, 21, 255))
        for j, tname in enumerate(("floor_a", "floor_b", "wall", "destructible", "sudden_death")):
            t = Image.open(ASSETS / "tiles" / theme / f"{tname}.png").convert("RGBA")
            canvas.alpha_composite(t, (bx + j * 70, by))

    # Row 3: Bomb (4 frames) + Powerups (5 icons) + Explosion FX sample
    bomb = Image.open(ASSETS / "props" / "bomb.png").convert("RGBA").resize((256, 64), Image.NEAREST)
    canvas.alpha_composite(bomb, (24, 300))
    pows = Image.open(ASSETS / "props" / "powerups.png").convert("RGBA").resize((320, 64), Image.NEAREST)
    canvas.alpha_composite(pows, (320, 300))
    exp = Image.open(ASSETS / "fx" / "explosion_tiles.png").convert("RGBA")
    exp_center = exp.crop((64, 0, 128, 64)).resize((96, 96), Image.NEAREST)
    canvas.alpha_composite(exp_center, (680, 284))
    ico = Image.open(ASSETS / "icons" / "icon-192.png").convert("RGBA").resize((128, 128), Image.NEAREST)
    canvas.alpha_composite(ico, (820, 280))

    canvas.save(PREVIEW_OUT)
    print(json.dumps({"verified": True, "preview": str(PREVIEW_OUT), "summary_counts": {k: len(v) for k, v in report.items()}}, indent=2))


if __name__ == "__main__":
    main()
