#!/usr/bin/env python3
"""Resumable Phase 2 NB3 orchestrator: remaining 9 characters (Option B) + 3 map tilesets + bomb/powerups.

Uses strictly `gemini-nano-banana-3` via scripts/generate_nb3_api.py.
Exits immediately with code 42 if all API keys hit quota.
"""
import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from generate_nb3_api import generate_image_nb3  # noqa: E402

STARTERS = ROOT / ".agents" / "skills" / "nb3-pixel-character-craft" / "starters" / "studio_64"
MANNEQUINS = ROOT / ".agents" / "skills" / "nb3-pixel-character-craft" / "mannequins" / "studio_64" / "topdown4" / "cards"
NB3_TOOLS = ROOT / ".agents" / "skills" / "nb3-pixel-character-craft" / "tools"

CHARS = [
    {
        "id": "terra",
        "name": "Terra",
        "starter": "jp_urban_nb3_card.png",
        "theme": "Green Forest Explorer",
        "hair_acc": "Warm chestnut brown hair peeking out from under a pointed emerald-green forest ranger hood/cap with a small golden leaf emblem.",
        "outfit": "Short leafy emerald cloak/mantle over a brown leather explorer vest, green tunic, sturdy brown belt with small pouch, dark brown pants and laced explorer boots. No weapon or bag touching adjacent frames.",
        "palette": "deep forest green #14532D, vibrant emerald #22C55E, warm earth brown #854D0E, leaf gold #EAB308",
        "eyes": "emerald-green",
        "back_desc": "back of emerald hood, chestnut hair tips, leafy emerald cloak back, and explorer boots",
    },
    {
        "id": "frost",
        "name": "Frost",
        "starter": "west_fantasy_nb3_card.png",
        "theme": "Ice-Blue Ninja",
        "hair_acc": "Spiky silver-ice white-blue hair, navy ninja headband with ice crystal crest, high-collar ice-blue ninja scarf.",
        "outfit": "Dark navy shinobi tunic with bright ice-cyan trim, frosted shoulder guards, pale frost-blue sash, dark shinobi pants and wrapped ninja boots. No weapon.",
        "palette": "deep midnight navy #1E293B, bright ice cyan #38BDF8, pale frost white #E0F2FE, slate indigo #334155",
        "eyes": "ice-cyan",
        "back_desc": "back of spiky silver-ice hair, navy headband knot, ice-blue scarf, and navy shinobi tunic back",
    },
    {
        "id": "volt",
        "name": "Volt",
        "starter": "west_fantasy_nb3_card.png",
        "theme": "Yellow Electric Engineer",
        "hair_acc": "Spiky bright lightning-yellow hair with dark charcoal tips, sleek cyan-lensed tech visor on forehead.",
        "outfit": "Bright yellow and dark slate insulated engineer jacket with lightning-bolt chest trim, cyan energy coil backpack (compact), utility belt, dark work pants, heavy yellow-trimmed boots.",
        "palette": "electric yellow #FACC15, dark slate #1E293B, spark cyan #0EA5E9, warm amber #F59E0B",
        "eyes": "electric-blue",
        "back_desc": "back of spiky yellow hair, visor strap, compact cyan energy coil pack, and yellow engineer jacket",
    },
    {
        "id": "shadow",
        "name": "Shadow",
        "starter": "west_fantasy_nb3_card.png",
        "theme": "Purple Shadow Assassin",
        "hair_acc": "Deep violet-black hair under a sleek pointed dark-purple assassin hood.",
        "outfit": "Dark midnight-purple cloak/mantle with glowing violet trim, layered dark plum tunic, silver-violet sash belt, dark assassin pants and stealth boots. No weapon.",
        "palette": "deep void purple #3B0764, neon violet #A855F7, midnight charcoal #18181B, pale lavender #E9D5FF",
        "eyes": "glowing-violet",
        "back_desc": "back of pointed dark-purple assassin hood, flowing violet-trimmed cloak back, and stealth boots",
    },
    {
        "id": "steel",
        "name": "Steel",
        "starter": "west_fantasy_nb3_card.png",
        "theme": "Grey Heavy Armored Robot",
        "hair_acc": "Compact riveted steel-grey mecha helmet head with small antenna fin and glowing cyan visor slit.",
        "outfit": "Heavy riveted steel-grey and gunmetal plate chest armor with glowing cyan power core on chest, sturdy segmented shoulder pauldrons, articulated mechanical arms, dark gunmetal legs and heavy steel boots.",
        "palette": "steel silver #94A3B8, gunmetal grey #334155, dark iron #0F172A, neon cyan #22D3EE",
        "eyes": "glowing cyan LED pixel visor eyes inside dark visor band (no mouth)",
        "back_desc": "back of steel mecha helmet with antenna, riveted back armor plate with cyan vent core, and mechanical legs",
        "is_robot": True,
    },
    {
        "id": "coral",
        "name": "Coral",
        "starter": "jp_urban_nb3_card.png",
        "theme": "Pink-Orange Cyber Skater",
        "hair_acc": "Trendy bob-cut neon coral-pink hair with orange-gold highlights and sleek white-orange cyber headphones.",
        "outfit": "Cropped coral-pink and tangerine-orange cyber tech jacket over dark charcoal hoodie, neon orange belt, dark skater shorts/pants, chunky glowing coral-orange cyber skater boots.",
        "palette": "coral pink #FB7185, tangerine orange #FB923C, deep charcoal #1F2937, cream white #FFF7ED",
        "eyes": "warm-coral-pink",
        "back_desc": "back of neon coral-pink bob hair, cyber headphone band, tangerine-pink jacket back, and skater boots",
    },
    {
        "id": "ember",
        "name": "Ember",
        "starter": "west_fantasy_nb3_card.png",
        "theme": "Orange Retro Pilot",
        "hair_acc": "Warm auburn hair under a classic brown leather aviator cap with brass-rimmed pilot goggles on forehead.",
        "outfit": "Bright sunset-orange and cream-trimmed retro bomber jacket, crisp white flying scarf, brown leather belt, dark khaki flight pants, sturdy brown aviator boots.",
        "palette": "vibrant orange #F97316, warm leather brown #78350F, cream white #FEF3C7, dark olive #27272A",
        "eyes": "warm-amber",
        "back_desc": "back of brown leather aviator cap, goggle strap, white flying scarf tail, and orange bomber jacket back",
    },
    {
        "id": "jade",
        "name": "Jade",
        "starter": "jp_urban_nb3_card.png",
        "theme": "Turquoise Alchemist",
        "hair_acc": "Braided/layered turquoise-teal hair with a stylish dark-teal alchemist beret and small gold pin.",
        "outfit": "Turquoise and gold-trimmed alchemist coat/robe (with clear center front slit over dark pants so both boots read crisply), dark belt with tiny glowing golden potion vial, dark teal boots.",
        "palette": "jade turquoise #14B8A6, deep teal #115E59, alchemy gold #FDE047, dark slate #1E293B",
        "eyes": "bright-teal",
        "back_desc": "back of dark-teal alchemist beret, braided turquoise hair, turquoise-gold coat back, and boots",
    },
    {
        "id": "nova",
        "name": "Nova",
        "starter": "west_fantasy_nb3_card.png",
        "theme": "White-Gold Space Explorer",
        "hair_acc": "Platinum-blonde/silver hair inside an open-front white-and-gold cosmic space helmet frame (face and eyes clearly visible).",
        "outfit": "Sleek pearl-white and radiant-gold sci-fi space explorer suit with subtle sky-blue energy piping, gold shoulder trims, white-gold space boots.",
        "palette": "pearl white #F8FAFC, radiant gold #FBBF24, cosmic navy #1E293B, energy blue #38BDF8",
        "eyes": "starlight-gold",
        "back_desc": "back of white-and-gold space helmet shell, compact white-gold jetpack trim, and space suit back",
    },
]


def face_rule_for(c: dict) -> str:
    if c.get("is_robot"):
        return "Glowing cyan 2x3 LED pixel eyes inside a dark visor slit with 1px white highlight, soft dark steel 1px outline; ZERO mouth line."
    return f"Expressive jewel 2x3 {c['eyes']} anime pixel eyes with 1px white catchlight, soft colored closed 1px outline; ZERO cartoon mouth line, ZERO heavy eyebrows, NEVER simplify to 1x2 dot eyes."


def build_ref1_prompt(c: dict) -> str:
    return f"""Redesign the pixel-art character in Image 1 into a brand-new original character while preserving Image 1's EXACT pixel craftsmanship, exact virtual pixel block size, exact head-to-body ratio (~2.7 heads, studio_64 proportions), exact 1px closed dark colored outline, exact 4-tone flat shading style, and exact eye rendering style.

NEW CHARACTER DESIGN — "{c['name'].upper()}" ({c['theme']}):
- Hair & Accessories: {c['hair_acc']}
- Outfit & Palette ({c['palette']}): {c['outfit']}
- Camera & Pose: Keep the exact same standing angle (3/4 front) and compact silhouette as Image 1 (no weapon).

STRICT RULES:
- {face_rule_for(c)}
- 100% flat solid pure magenta (#FF00FF) background.
- ZERO ground shadow, ZERO anti-aliasing, ZERO blur, ZERO text or labels, crisp square pixel blocks."""


def build_b0_prompt(c: dict, kind: str, direction: str) -> str:
    if direction == "S":
        cam = "3/4 Top-Down facing South (towards camera)"
        face = face_rule_for(c)
    elif direction == "E":
        cam = "3/4 Top-Down facing EAST (facing RIGHT)"
        face = face_rule_for(c)
    else:
        cam = "3/4 Top-Down facing NORTH (walking/standing away from camera)"
        face = f"BACK VIEW ONLY: show {c['back_desc']}. STRICTLY ZERO eyes, ZERO face visible!"

    if kind == "walk":
        motion = "NATURAL LIVING MOTION (NO ROBOTIC FROZEN HEAD): Keep identity, hair/helmet, outfit palette, and proportions 100% consistent across all 8 frames, while letting head, neck, shoulders, and hem move naturally as one connected living spine following Image 2's gentle 1-2px weight-transfer walk bob!"
    else:
        motion = "Standing idle with subtle 1px chest/shoulder breathing and gentle accessory sway across the 8 frames while keeping feet planted."

    return f"""Dress ALL 8 greyscale pixel-art mannequin poses in Image 2 (2 rows x 4 columns: Top row = Frames 1-4, Bottom row = Frames 5-8) as the exact character "{c['name']}" from Image 1, preserving EVERY pixel block position, limb angle, foot placement, and body silhouette from Image 2.

STRICT 2x4 GRID & STYLE LOCK:
- Output a 4:3 image (2 rows x 4 columns = 8 frames) on a 100% flat solid #FF00FF magenta background.
- Match Image 2's EXACT coarse virtual pixel grid (180x135 blocks: ~2.7-head studio_64 RPG proportions, ~54-59 virtual pixel blocks tall). Each virtual pixel must be a crisp solid square block — ZERO sub-pixel fine lines, ZERO blur, ZERO anti-aliasing, ZERO magenta halo, ZERO ground shadow, ZERO text, ZERO grid lines.
- Keep all 8 frames strictly inside their slots with clean magenta separation between rows and columns.
- Limb color guide in Image 2: Bright Silver = character's RIGHT arm/leg & torso; Deep Slate = character's LEFT arm/leg; Mid Grey = head & waist. Follow the exact left/right limb swap pixel-for-pixel!
- Camera & Facing: {cam}.
- {motion}
- Face rule: {face}"""


def build_emotes_prompt(c: dict) -> str:
    return f"""Create a 4:3 2x4 sprite sheet (2 rows x 4 columns = 8 frames) of the exact character "{c['name']}" from Image 1 on a 100% flat solid #FF00FF magenta background, strictly aligned to the 8 frame slot positions and 180x135 virtual pixel grid of Image 2 (~2.7-head studio_64 proportions, ~54-59 virtual pixel blocks tall).

TOP ROW (Frames 1-4) = VICTORY CELEBRATION (facing South):
- Frame 1: Knees bent preparing to jump, arms lowered.
- Frame 2: Energetic mid-air victory hop with right fist raised high above head.
- Frame 3: Peak joyful fist-pump pose with both fists raised in triumph.
- Frame 4: Landing back down with confident hero stance, fists at waist.

BOTTOM ROW (Frames 5-8) = DEFEAT / ELIMINATION (facing South):
- Frame 5: Hit stagger recoil, leaning back, arms out in shock.
- Frame 6: Dropping to one knee, dizzy/slumping forward.
- Frame 7: Falling onto the ground, sitting/tilting sideways.
- Frame 8: Knocked out flat/slumped on the ground (compact, still inside slot).

STRICT RULES:
- Crisp solid square virtual pixel blocks matching Image 1's exact palette, 1px closed dark outline, ZERO cartoon mouth line, ZERO blur, ZERO anti-aliasing, ZERO ground shadow, ZERO text, ZERO grid lines.
- Keep every frame strictly inside its own slot with clean #FF00FF magenta separation."""


TILE_CARDS = [
    (
        ROOT / "pixel_chars" / "tiles" / "raw" / "tiles_classic.png",
        """Pure 2D retro top-down pixel-art game tileset sheet (16:9), 5 separate square 64x64 pixel-art tiles arranged evenly in ONE horizontal 1x5 row on a 100% flat solid #FF00FF magenta background with wide magenta gaps between tiles:
1. Tile 1 (floor_a): Light sunlit meadow grass & pale stone checker tile, crisp 16-bit Bomberman arena ground.
2. Tile 2 (floor_b): Slightly darker muted sage grass & slate checker tile (subtle checkerboard pair with Tile 1).
3. Tile 3 (wall): Indestructible solid carved grey stone fortress pillar block with top-left bevel highlight and 1px dark outline.
4. Tile 4 (destructible): Breakable warm terracotta red-orange brick block with crisp mortar lines and subtle cracks.
5. Tile 5 (sudden_death): Heavy dark iron-steel falling crusher block with subtle warning rivets.

STRICT RULES: Exact square top-down tile geometry, crisp 1px dark outlines, 4-tone flat pixel shading, ZERO perspective skew, ZERO anti-aliasing, ZERO blur, ZERO labels/text, ZERO drop shadows, pure #FF00FF magenta between all 5 tiles.""",
    ),
    (
        ROOT / "pixel_chars" / "tiles" / "raw" / "tiles_castle.png",
        """Pure 2D retro top-down pixel-art game tileset sheet (16:9), 5 separate square 64x64 pixel-art tiles arranged evenly in ONE horizontal 1x5 row on a 100% flat solid #FF00FF magenta background with wide magenta gaps between tiles:
1. Tile 1 (floor_a): Medieval castle mossy cobblestone courtyard tile (warm slate stone with tiny moss specks).
2. Tile 2 (floor_b): Slightly darker shaded castle cobblestone tile (pairs seamlessly with Tile 1).
3. Tile 3 (wall): Indestructible ornate medieval stone turret wall block with carved battlements and top-left bevel.
4. Tile 4 (destructible): Breakable banded oak wooden supply crate / barrel-top block with iron corner brackets.
5. Tile 5 (sudden_death): Heavy spiked obsidian-iron fortress crusher block.

STRICT RULES: Exact square top-down tile geometry, crisp 1px dark outlines, 4-tone flat pixel shading, ZERO perspective skew, ZERO anti-aliasing, ZERO blur, ZERO labels/text, ZERO drop shadows, pure #FF00FF magenta between all 5 tiles.""",
    ),
    (
        ROOT / "pixel_chars" / "tiles" / "raw" / "tiles_volcanic.png",
        """Pure 2D retro top-down pixel-art game tileset sheet (16:9), 5 separate square 64x64 pixel-art tiles arranged evenly in ONE horizontal 1x5 row on a 100% flat solid #FF00FF magenta background with wide magenta gaps between tiles:
1. Tile 1 (floor_a): Dark basalt industrial lab metal grate tile with faint warm magma under-glow.
2. Tile 2 (floor_b): Darker volcanic iron plate floor tile (pairs seamlessly with Tile 1).
3. Tile 3 (wall): Indestructible obsidian-steel reactor wall block with subtle amber-yellow hazard corner trim.
4. Tile 4 (destructible): Breakable dark volcanic rock block veined with glowing orange magma crystal cracks.
5. Tile 5 (sudden_death): Heavy molten-rimmed tungsten crusher block.

STRICT RULES: Exact square top-down tile geometry, crisp 1px dark outlines, 4-tone flat pixel shading, ZERO perspective skew, ZERO anti-aliasing, ZERO blur, ZERO labels/text, ZERO drop shadows, pure #FF00FF magenta between all 5 tiles.""",
    ),
    (
        ROOT / "pixel_chars" / "props" / "raw" / "props_bomb_powerups.png",
        """Pure 2D retro top-down pixel-art game props sheet (16:9), 10 separate crisp 64x64 sprites arranged in a clean 2x5 grid (2 rows x 5 columns) on a 100% flat solid #FF00FF magenta background with wide magenta gaps between every sprite:
TOP ROW (5 sprites):
- Col 1-4: 4-frame animation of a classic round dark-iron Bomberman bomb pulsing slightly larger/warmer with a glowing golden-orange fuse spark on top (Frame 1 normal, Frame 2 slight pulse, Frame 3 glowing red-hot pulse, Frame 4 normal).
- Col 5: Iconic bold emblem bomb icon (for app icon).

BOTTOM ROW (5 framed square arcade powerup tiles, high-contrast 1px dark outline + bright colored icon):
- Col 1: BLUE framed tile with white/cyan "+1 BOMB" icon (Extra Bomb).
- Col 2: ORANGE-RED framed tile with bright yellow/orange FLAME icon (Flame Range).
- Col 3: YELLOW-CYAN framed tile with winged SPEED SKATE boot icon (Speed Up).
- Col 4: EMERALD-GREEN framed tile with dynamic KICK BOOT hitting a mini bomb icon (Bomb Kick).
- Col 5: GOLD-CYAN framed tile with radiant ENERGY SHIELD icon (Shield).

STRICT RULES: Crisp square virtual pixel blocks, 1px dark outline, ZERO blur, ZERO anti-aliasing, ZERO text labels outside icons, ZERO shadows, pure #FF00FF magenta between all 10 sprites.""",
    ),
]


def run_process_char(c: dict, paths: dict[str, Path]) -> None:
    cmd = [
        sys.executable,
        str(ROOT / "scripts" / "process_nb3_char.py"),
        "--char-id", c["id"],
        "--name", c["name"],
        "--ref1", str(paths["ref1"]),
        "--walk-s", str(paths["walk_S"]),
        "--walk-e", str(paths["walk_E"]),
        "--walk-n", str(paths["walk_N"]),
        "--idle-s", str(paths["idle_S"]),
        "--idle-e", str(paths["idle_E"]),
        "--idle-n", str(paths["idle_N"]),
        "--emotes", str(paths["emotes"]),
    ]
    p = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"process_nb3_char failed for {c['id']}:\n{p.stdout}\n{p.stderr}")
    print(f"[QC PASS] {c['id']} assembled & verified.", flush=True)


def smoke_test() -> None:
    terra = CHARS[0]
    ref1 = ROOT / "pixel_chars" / "terra" / "raw" / "terra_ref1.png"
    out = ROOT / "pixel_chars" / "terra" / "raw" / "terra_walk_S_2x4.png"
    ok, msg = generate_image_nb3(
        prompt=build_b0_prompt(terra, "walk", "S"),
        refs=[ref1, MANNEQUINS / "ref2_walk_S_2x4.png"],
        aspect="4:3",
        resolution="2K",
        out_path=out,
    )
    print(f"[SMOKE] terra walk_S -> {ok}: {msg}", flush=True)
    strip = ROOT / "pixel_chars" / "terra" / "strips" / "terra_S.png"
    strip.parent.mkdir(parents=True, exist_ok=True)
    p = subprocess.run(
        [
            sys.executable,
            str(NB3_TOOLS / "extract_nb3_strip.py"),
            "--input", str(out),
            "--archetype", "studio_64",
            "--output", str(strip),
        ],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    print(p.stdout, flush=True)
    if p.returncode != 0:
        print(p.stderr, file=sys.stderr, flush=True)
        sys.exit(p.returncode)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke-test", action="store_true")
    ap.add_argument("--only", help="Only run one character id or 'tiles'")
    args = ap.parse_args()

    if args.smoke_test:
        smoke_test()
        return

    done_count = 0
    total_est = 75
    for c in CHARS:
        if args.only and args.only != c["id"]:
            continue
        cid = c["id"]
        raw_dir = ROOT / "pixel_chars" / cid / "raw"
        raw_dir.mkdir(parents=True, exist_ok=True)

        ref1 = raw_dir / f"{cid}_ref1.png"
        ok, msg = generate_image_nb3(
            prompt=build_ref1_prompt(c),
            refs=[STARTERS / c["starter"]],
            aspect="1:1",
            resolution="1K",
            out_path=ref1,
        )
        done_count += 1
        print(f"[{done_count}/{total_est}] {cid} ref1 -> {msg}", flush=True)

        paths: dict[str, Path] = {"ref1": ref1}
        jobs = [
            ("walk_S", "walk", "S", MANNEQUINS / "ref2_walk_S_2x4.png"),
            ("walk_E", "walk", "E", MANNEQUINS / "ref2_walk_E_2x4.png"),
            ("walk_N", "walk", "N", MANNEQUINS / "ref2_walk_N_2x4.png"),
            ("idle_S", "idle", "S", MANNEQUINS / "ref2_idle_S_2x4.png"),
            ("idle_E", "idle", "E", MANNEQUINS / "ref2_idle_E_2x4.png"),
            ("idle_N", "idle", "N", MANNEQUINS / "ref2_idle_N_2x4.png"),
        ]
        for key, kind, direction, man_path in jobs:
            out_p = raw_dir / f"{cid}_{key}_2x4.png"
            ok, msg = generate_image_nb3(
                prompt=build_b0_prompt(c, kind, direction),
                refs=[ref1, man_path],
                aspect="4:3",
                resolution="2K",
                out_path=out_p,
            )
            done_count += 1
            print(f"[{done_count}/{total_est}] {cid} {key} -> {msg}", flush=True)
            paths[key] = out_p

        emotes_p = raw_dir / f"{cid}_emotes_2x4.png"
        ok, msg = generate_image_nb3(
            prompt=build_emotes_prompt(c),
            refs=[ref1, MANNEQUINS / "ref2_idle_S_2x4.png"],
            aspect="4:3",
            resolution="2K",
            out_path=emotes_p,
        )
        done_count += 1
        print(f"[{done_count}/{total_est}] {cid} emotes -> {msg}", flush=True)
        paths["emotes"] = emotes_p

        run_process_char(c, paths)

    if not args.only or args.only == "tiles":
        for out_p, prompt in TILE_CARDS:
            ok, msg = generate_image_nb3(
                prompt=prompt,
                refs=[],
                aspect="16:9",
                resolution="2K",
                out_path=out_p,
            )
            done_count += 1
            print(f"[{done_count}/{total_est}] {out_p.name} -> {msg}", flush=True)


if __name__ == "__main__":
    main()
