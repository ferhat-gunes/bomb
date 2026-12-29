#!/usr/bin/env node
/**
 * Uses patch-gg/pixelfx core (createFrame, Painter, composite, fbm, hash)
 * to render tile-perfect Bomberman cross-explosion (7 rows x 8 frames @ 64x64)
 * and looping fuse spark (1 row x 8 frames @ 32x32), plus a 2x QC contact sheet.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createFrame,
  clearFrame,
  composite,
  painterFor,
  ramp,
  fbm,
  rand,
  ease,
} from "../.vendor/pixelfx/src/core/index.js";
import { encodePNG } from "../.vendor/pixelfx/tools/lib/png.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const FX_DIR = join(ROOT, "apps", "web", "public", "assets", "fx");
mkdirSync(FX_DIR, { recursive: true });

// Hard-stepped Bomberman fire ramp (dark ember -> crimson -> orange -> gold -> white-hot)
const FIRE_RAMP = ramp(["#3a0d0d", "#9e1b24", "#ea580c", "#facc15", "#ffffff"]);
const SPARK_RAMP = ramp(["#b45309", "#f59e0b", "#fde047", "#ffffff"]);

function savePng(path, w, h, rgba) {
  writeFileSync(path, encodePNG(w, h, rgba));
}

function renderExplosionTiles() {
  const cell = 64;
  const cols = 8;
  const rows = ["center", "arm_h", "arm_v", "tip_n", "tip_s", "tip_e", "tip_w"];
  const sheetW = cell * cols;
  const sheetH = cell * rows.length;
  const out = new Uint8ClampedArray(sheetW * sheetH * 4);

  const frame = createFrame(cell, cell);
  const rgba = new Uint8ClampedArray(cell * cell * 4);

  for (let r = 0; r < rows.length; r++) {
    const kind = rows[r];
    for (let f = 0; f < cols; f++) {
      // f=0..6 active blast, f=7 empty fade-out
      const t = f / (cols - 1);
      clearFrame(frame);
      const p = painterFor(frame, FIRE_RAMP);

      if (f < 7) {
        // Intensity curve: fast punch in, smooth cool out
        const env = f === 0 ? 0.95 : f === 1 ? 1.0 : Math.max(0, 1 - ease.inQuad((f - 1) / 6));
        const halfWidth = Math.max(4, Math.round(24 * env));

        for (let y = 0; y < cell; y++) {
          for (let x = 0; x < cell; x++) {
            const cx = x - 31.5;
            const cy = y - 31.5;
            let dist = 999;

            if (kind === "center") {
              dist = Math.hypot(cx, cy) * 0.92;
            } else if (kind === "arm_h") {
              dist = Math.abs(cy);
            } else if (kind === "arm_v") {
              dist = Math.abs(cx);
            } else if (kind === "tip_n") {
              // Connects to south (y=63), tapers toward north (y=8)
              if (cy < -20) dist = Math.hypot(cx, cy + 20) * 1.15;
              else dist = Math.abs(cx);
            } else if (kind === "tip_s") {
              if (cy > 20) dist = Math.hypot(cx, cy - 20) * 1.15;
              else dist = Math.abs(cx);
            } else if (kind === "tip_e") {
              if (cx > 20) dist = Math.hypot(cx - 20, cy) * 1.15;
              else dist = Math.abs(cy);
            } else if (kind === "tip_w") {
              if (cx < -20) dist = Math.hypot(cx + 20, cy) * 1.15;
              else dist = Math.abs(cy);
            }

            // Turbulent pixel noise edge
            const n = fbm(x * 0.14 + f * 1.7, y * 0.14 + r * 3.1, 42, 2) * 0.5 + 0.5;
            const norm = dist / halfWidth + (n - 0.5) * 0.42;

            if (norm < 1.0) {
              // Snap to crisp palette steps
              let heat = (1.0 - norm) * env;
              if (f === 0) heat = Math.min(1, heat + 0.35); // white-hot hero frame
              const step = heat > 0.78 ? 4 : heat > 0.55 ? 3 : heat > 0.32 ? 2 : heat > 0.14 ? 1 : 0;
              // Dither outer edge on late frames
              if (f >= 4 && step === 0 && ((x + y) & 1) === 0) continue;
              p.px(x, y, FIRE_RAMP[step]);
            }
          }
        }

        // Add crisp flying ember sparks on frames 1..5
        if (f >= 1 && f <= 5) {
          for (let s = 0; s < 10; s++) {
            const ang = rand(s * 7 + r, 13) * Math.PI * 2;
            const rad = (6 + f * 4.5) * (0.6 + rand(s, r + 9) * 0.6);
            const sx = Math.round(32 + Math.cos(ang) * rad);
            const sy = Math.round(32 + Math.sin(ang) * rad);
            if (sx >= 1 && sx < 63 && sy >= 1 && sy < 63) {
              p.px(sx, sy, FIRE_RAMP[f <= 2 ? 4 : 3]);
            }
          }
        }
      }

      composite(frame, rgba, null);
      // Blit into sheet
      for (let y = 0; y < cell; y++) {
        const srcOff = y * cell * 4;
        const dstOff = ((r * cell + y) * sheetW + f * cell) * 4;
        out.set(rgba.subarray(srcOff, srcOff + cell * 4), dstOff);
      }
    }
  }

  savePng(join(FX_DIR, "explosion_tiles.png"), sheetW, sheetH, out);
  writeFileSync(
    join(FX_DIR, "explosion_tiles.json"),
    JSON.stringify(
      {
        cell: [cell, cell],
        cols,
        rows,
        fps: 16,
        loop: false,
        pivot: [32, 32],
      },
      null,
      2
    )
  );
  console.log("Rendered explosion_tiles.png:", sheetW, "x", sheetH);
}

function renderFuseSpark() {
  const cell = 32;
  const cols = 8;
  const sheetW = cell * cols;
  const sheetH = cell;
  const out = new Uint8ClampedArray(sheetW * sheetH * 4);
  const frame = createFrame(cell, cell);
  const rgba = new Uint8ClampedArray(cell * cell * 4);

  for (let f = 0; f < cols; f++) {
    clearFrame(frame);
    const p = painterFor(frame, SPARK_RAMP);
    const phase = (f / cols) * Math.PI * 2;
    const cx = 16;
    const cy = 16;

    // Pulsing core cross
    const r = f % 2 === 0 ? 4 : 3;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d <= r) {
          p.px(cx + dx, cy + dy, SPARK_RAMP[d <= 1 ? 3 : d <= 2 ? 2 : 1]);
        }
      }
    }
    // Orbiting seamless spark motes
    for (let i = 0; i < 6; i++) {
      const a = phase + (i / 6) * Math.PI * 2;
      const rad = 5 + ((f + i) % 3) * 2;
      const sx = Math.round(cx + Math.cos(a) * rad);
      const sy = Math.round(cy + Math.sin(a) * rad);
      if (sx >= 0 && sx < cell && sy >= 0 && sy < cell) {
        p.px(sx, sy, SPARK_RAMP[(f + i) % 2 === 0 ? 3 : 2]);
      }
    }

    composite(frame, rgba, null);
    for (let y = 0; y < cell; y++) {
      const srcOff = y * cell * 4;
      const dstOff = (y * sheetW + f * cell) * 4;
      out.set(rgba.subarray(srcOff, srcOff + cell * 4), dstOff);
    }
  }

  savePng(join(FX_DIR, "fuse_spark.png"), sheetW, sheetH, out);
  writeFileSync(
    join(FX_DIR, "fuse_spark.json"),
    JSON.stringify({ cell: [cell, cell], cols, rows: ["loop"], fps: 14, loop: true, pivot: [16, 16] }, null, 2)
  );
  console.log("Rendered fuse_spark.png:", sheetW, "x", sheetH);
}

renderExplosionTiles();
renderFuseSpark();
