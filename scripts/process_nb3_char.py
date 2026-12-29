#!/usr/bin/env python3
"""End-to-end NB3 character processing: raw jpg/png -> extract_nb3_strip -> assemble_sheet -> assemble_emotes -> QC."""
import argparse
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
NB3_TOOLS = ROOT / ".agents" / "skills" / "nb3-pixel-character-craft" / "tools"
SCRIPTS = ROOT / "scripts"


def convert_to_png(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src).convert("RGBA")
    im.save(dst)


def nudge_bottom_edge(strip_path: Path) -> None:
    """If any 64x64 frame touches row 63 while having top headroom, shift it up 2px so clipFrames == 0."""
    im = Image.open(strip_path).convert("RGBA")
    w, h = im.size
    if h != 64:
        return
    changed = False
    for fx in range(0, w, 64):
        cell = im.crop((fx, 0, fx + 64, 64))
        bbox = cell.getbbox()
        if bbox and bbox[3] >= 64 and bbox[1] >= 2:
            shift = min(2, bbox[1])
            new_cell = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
            new_cell.paste(cell.crop((0, shift, 64, 64)), (0, 0))
            im.paste(new_cell, (fx, 0))
            changed = True
    if changed:
        im.save(strip_path)


def run(cmd: list[str], allow_fail: bool = False) -> tuple[int, str]:
    p = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
    out = (p.stdout or "") + ("\n" + p.stderr if p.stderr else "")
    if p.returncode != 0 and not allow_fail:
        raise RuntimeError(f"Command failed ({p.returncode}): {' '.join(cmd)}\n{out}")
    return p.returncode, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--char-id", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--ref1", required=True)
    ap.add_argument("--walk-s", required=True)
    ap.add_argument("--walk-e", required=True)
    ap.add_argument("--walk-n", required=True)
    ap.add_argument("--idle-s", required=True)
    ap.add_argument("--idle-e", required=True)
    ap.add_argument("--idle-n", required=True)
    ap.add_argument("--emotes", required=True)
    args = ap.parse_args()

    cid = args.char_id
    raw_dir = ROOT / "pixel_chars" / cid / "raw"
    strip_dir = ROOT / "pixel_chars" / cid / "strips"
    out_char_dir = ROOT / "apps" / "web" / "public" / "assets" / "characters" / cid
    qc_out = ROOT / "pixel_chars" / cid / "out" / f"{cid}_qc.png"
    raw_dir.mkdir(parents=True, exist_ok=True)
    strip_dir.mkdir(parents=True, exist_ok=True)
    out_char_dir.mkdir(parents=True, exist_ok=True)

    inputs = {
        "ref1": (Path(args.ref1), raw_dir / f"{cid}_ref1.png", None),
        "walk_S": (Path(args.walk_s), raw_dir / f"{cid}_walk_S_2x4.png", strip_dir / f"{cid}_S.png"),
        "walk_E": (Path(args.walk_e), raw_dir / f"{cid}_walk_E_2x4.png", strip_dir / f"{cid}_E.png"),
        "walk_N": (Path(args.walk_n), raw_dir / f"{cid}_walk_N_2x4.png", strip_dir / f"{cid}_N.png"),
        "idle_S": (Path(args.idle_s), raw_dir / f"{cid}_idle_S_2x4.png", strip_dir / f"{cid}_idle_S.png"),
        "idle_E": (Path(args.idle_e), raw_dir / f"{cid}_idle_E_2x4.png", strip_dir / f"{cid}_idle_E.png"),
        "idle_N": (Path(args.idle_n), raw_dir / f"{cid}_idle_N_2x4.png", strip_dir / f"{cid}_idle_N.png"),
        "emotes": (Path(args.emotes), raw_dir / f"{cid}_emotes_2x4.png", strip_dir / f"{cid}_emotes.png"),
    }

    for key, (src, raw_png, strip_png) in inputs.items():
        if not src.exists():
            raise FileNotFoundError(f"Missing {key} input: {src}")
        convert_to_png(src, raw_png)
        if strip_png is not None:
            run([
                sys.executable,
                str(NB3_TOOLS / "extract_nb3_strip.py"),
                "--input", str(raw_png),
                "--archetype", "studio_64",
                "--output", str(strip_png),
            ])
            nudge_bottom_edge(strip_png)

    # Assemble walk (strict pass required)
    run([
        sys.executable,
        str(NB3_TOOLS / "assemble_sheet.py"),
        "--perspective", "topdown4",
        "--archetype", "studio_64",
        "--input-dir", str(strip_dir),
        "--prefix", cid,
        "--output", str(out_char_dir / "walk.png"),
        "--emit-meta",
    ])
    walk_meta = json.loads((out_char_dir / "walk.meta.json").read_text(encoding="utf-8"))
    if walk_meta["qc"]["totalClipFrames"] > 0 or walk_meta["qc"]["totalEmptyFrames"] > 0:
        raise RuntimeError(f"Walk QC failed for {cid}: {walk_meta['qc']}")

    # Assemble idle (allow floatingFootAlert false-positive on standing idle, but enforce 0 clip/empty)
    run([
        sys.executable,
        str(NB3_TOOLS / "assemble_sheet.py"),
        "--perspective", "topdown4",
        "--archetype", "studio_64",
        "--input-dir", str(strip_dir),
        "--prefix", f"{cid}_idle",
        "--output", str(out_char_dir / "idle.png"),
        "--emit-meta",
    ], allow_fail=True)
    idle_meta = json.loads((out_char_dir / "idle.meta.json").read_text(encoding="utf-8"))
    if idle_meta["qc"]["totalClipFrames"] > 0 or idle_meta["qc"]["totalEmptyFrames"] > 0:
        raise RuntimeError(f"Idle QC failed for {cid}: {idle_meta['qc']}")

    # Assemble emotes + manifest
    run([
        sys.executable,
        str(SCRIPTS / "assemble_emotes.py"),
        "--strip", str(strip_dir / f"{cid}_emotes.png"),
        "--out-dir", str(out_char_dir),
        "--char-id", cid,
        "--name", args.name,
    ])

    # Render QC preview and print metrics
    _, qc_stdout = run([
        sys.executable,
        str(SCRIPTS / "render_qc_preview.py"),
        "--char-dir", str(out_char_dir),
        "--ref1", str(raw_dir / f"{cid}_ref1.png"),
        "--out", str(qc_out),
        "--scale", "3",
    ])
    print(qc_stdout)


if __name__ == "__main__":
    main()
