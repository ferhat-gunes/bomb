import {
  Direction,
  FlamePart,
  GameState,
  PlayerState,
  PowerupType,
  TILE_SIZE,
  TileType,
} from "@bomb/shared";
import { AsepriteSheet, AssetAtlas } from "./assets.js";
import { VfxManager } from "./vfx.js";

const DIR_ROW: Record<Direction, number> = { S: 0, E: 1, N: 2, W: 3 };
const FLAME_ROW: Record<FlamePart, number> = {
  center: 0,
  arm_h: 1,
  arm_v: 2,
  tip_n: 3,
  tip_s: 4,
  tip_e: 5,
  tip_w: 6,
};
const POWERUP_COL: Record<PowerupType, number> = {
  bomb_up: 0,
  fire_up: 1,
  speed_up: 2,
  kick: 3,
  shield: 4,
};

export class GameRenderer {
  private camX = 0;
  private camY = 0;
  private camInitialized = false;
  private timeMs = 0;

  resetCamera(): void {
    this.camInitialized = false;
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    state: GameState,
    atlas: AssetAtlas,
    vfx: VfxManager,
    localPlayerId: string | null,
    spectateIndex: number,
    dtMs: number
  ): void {
    this.timeMs += dtMs;
    ctx.imageSmoothingEnabled = false;

    const worldW = state.width * TILE_SIZE;
    const worldH = state.height * TILE_SIZE;

    // Close-up fullscreen camera: keep tiles large & crisp (~10-12 tiles across desktop, ~6 tiles mobile)
    const targetZoom =
      viewW >= 820
        ? Math.max(1.35, Math.min(2.0, viewW / (11.5 * TILE_SIZE)))
        : Math.max(1.0, Math.min(1.45, viewW / (6.0 * TILE_SIZE)));
    // Ensure we don't zoom out past the map if the screen is tall, while keeping close-up feel
    const minCoverZoom = Math.min(viewW / worldW, viewH / worldH);
    const zoom = Math.max(targetZoom, minCoverZoom);

    const visibleW = viewW / zoom;
    const visibleH = viewH / zoom;

    // Pick camera target: local alive player -> spectated living player -> map center
    const localPlayer = state.players.find((p) => p.id === localPlayerId);
    let targetPlayer: PlayerState | undefined = localPlayer?.alive ? localPlayer : undefined;
    if (!targetPlayer) {
      const living = state.players.filter((p) => p.alive);
      if (living.length > 0) {
        targetPlayer = living[spectateIndex % living.length];
      }
    }

    let desiredCamX = (worldW - visibleW) / 2;
    let desiredCamY = (worldH - visibleH) / 2;

    if (targetPlayer && (worldW > visibleW || worldH > visibleH)) {
      if (worldW > visibleW) {
        desiredCamX = targetPlayer.x * TILE_SIZE - visibleW / 2;
        desiredCamX = Math.max(0, Math.min(worldW - visibleW, desiredCamX));
      }
      if (worldH > visibleH) {
        desiredCamY = targetPlayer.y * TILE_SIZE - visibleH / 2;
        desiredCamY = Math.max(0, Math.min(worldH - visibleH, desiredCamY));
      }
    }

    if (!this.camInitialized) {
      this.camX = desiredCamX;
      this.camY = desiredCamY;
      this.camInitialized = true;
    } else {
      const lerpFactor = 1 - Math.exp(-dtMs * 0.01);
      this.camX += (desiredCamX - this.camX) * lerpFactor;
      this.camY += (desiredCamY - this.camY) * lerpFactor;
    }

    const { sx, sy } = vfx.getShakeOffset();

    ctx.fillStyle = "#080C17";
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(Math.round(-this.camX + sx), Math.round(-this.camY + sy));
    ctx.imageSmoothingEnabled = false;

    const tileset = atlas.tiles[state.mapId];

    // 1. Floor layer + subtle 3D cast drop shadows south of solid tiles
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const floorImg = (x + y) % 2 === 0 ? tileset.floorA : tileset.floorB;
        ctx.drawImage(floorImg, x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        if (y > 0) {
          const above = state.tiles[(y - 1) * state.width + x];
          if (above === TileType.Wall || above === TileType.Destructible || above === TileType.SuddenDeath) {
            ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
            ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, 10);
          }
        }
      }
    }

    // 2. Sudden Death telegraph warnings
    for (const w of state.fallingWarnings) {
      const pulse = 0.35 + 0.35 * Math.sin(this.timeMs * 0.02);
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
      ctx.fillRect(w.tx * TILE_SIZE + 4, w.ty * TILE_SIZE + 4, TILE_SIZE - 8, TILE_SIZE - 8);
      ctx.strokeStyle = "#FCA5A5";
      ctx.lineWidth = 2;
      ctx.strokeRect(w.tx * TILE_SIZE + 4, w.ty * TILE_SIZE + 4, TILE_SIZE - 8, TILE_SIZE - 8);
    }

    // 3. Powerups (gentle bob + glowing halo so dropped items stand out)
    for (const pu of state.powerups) {
      const bob = Math.round(Math.sin(this.timeMs * 0.006 + pu.tx) * 3);
      const col = POWERUP_COL[pu.type];
      const cx = pu.tx * TILE_SIZE + TILE_SIZE / 2;
      const cy = pu.ty * TILE_SIZE + TILE_SIZE / 2 + 4;
      const glowAlpha = 0.25 + 0.15 * Math.sin(this.timeMs * 0.008 + pu.ty);
      ctx.fillStyle = `rgba(250, 204, 21, ${glowAlpha.toFixed(2)})`;
      ctx.fillRect(cx - 24, cy - 22, 48, 44);
      ctx.drawImage(
        atlas.powerups,
        col * 64,
        0,
        64,
        64,
        pu.tx * TILE_SIZE + 6,
        pu.ty * TILE_SIZE + 6 + bob,
        TILE_SIZE - 12,
        TILE_SIZE - 12
      );
    }

    // 4. Ground Bombs + fuse sparks
    for (const b of state.bombs) {
      if (b.tossDurationMs) continue;
      const fuseRatio = Math.max(0, b.fuseMs / 2400);
      const fps = b.chainTriggered ? 22 : fuseRatio < 0.3 ? 14 : 7;
      const frame = Math.floor((this.timeMs / 1000) * fps) % 4;
      const bx = Math.round(b.x * TILE_SIZE - TILE_SIZE / 2);
      const by = Math.round(b.y * TILE_SIZE - TILE_SIZE / 2);
      if (b.chainTriggered) {
        const flashOn = Math.floor(this.timeMs / 75) % 2 === 0;
        ctx.fillStyle = flashOn ? "rgba(239, 68, 68, 0.45)" : "rgba(250, 204, 21, 0.45)";
        ctx.fillRect(bx + 6, by + 6, TILE_SIZE - 12, TILE_SIZE - 12);
      }
      ctx.drawImage(atlas.bomb, frame * 64, 0, 64, 64, bx, by, TILE_SIZE, TILE_SIZE);

      const sparkFrame = Math.floor((this.timeMs / 1000) * 14) % 8;
      ctx.drawImage(atlas.fuseSpark, sparkFrame * 32, 0, 32, 32, bx + 20, by - 4, 32, 32);
    }

    // 5. Explosion flames
    for (const f of state.flames) {
      const progress = 1 - Math.max(0, f.remainingMs / f.durationMs);
      const col = Math.min(7, Math.floor(progress * 8));
      const row = FLAME_ROW[f.part];
      ctx.drawImage(
        atlas.explosionTiles,
        col * 64,
        row * 64,
        64,
        64,
        f.tx * TILE_SIZE,
        f.ty * TILE_SIZE,
        TILE_SIZE,
        TILE_SIZE
      );
    }

    // 6. Y-sorted solid tiles & characters
    const renderItems: Array<{ sortY: number; draw: () => void }> = [];

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const t = state.tiles[y * state.width + x];
        if (t === TileType.Wall || t === TileType.Destructible || t === TileType.SuddenDeath) {
          const img =
            t === TileType.Wall
              ? tileset.wall
              : t === TileType.Destructible
                ? tileset.destructible
                : tileset.suddenDeath;
          renderItems.push({
            sortY: (y + 1) * TILE_SIZE,
            draw: () => {
              ctx.drawImage(img, x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            },
          });
        }
      }
    }

    for (const p of state.players) {
      if (!p.alive) continue;
      renderItems.push({
        sortY: p.y * TILE_SIZE + 18,
        draw: () => this.drawPlayer(ctx, p, atlas, p.id === localPlayerId),
      });
    }

    renderItems.sort((a, b) => a.sortY - b.sortY);
    for (const item of renderItems) {
      item.draw();
    }

    // 6.5 Airborne thrown bombs (fly over walls, blocks and players)
    for (const b of state.bombs) {
      if (!b.tossDurationMs) continue;
      const t = Math.min(1, (b.tossElapsedMs ?? 0) / b.tossDurationMs);
      const arcHeight = Math.sin(t * Math.PI) * 44;
      const groundCx = Math.round(b.x * TILE_SIZE);
      const groundCy = Math.round(b.y * TILE_SIZE + 14);
      const shadowScale = 1 - 0.35 * Math.sin(t * Math.PI);

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(groundCx, groundCy, 16 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.fill();
      ctx.restore();

      const frame = Math.floor((this.timeMs / 1000) * 12) % 4;
      const bx = Math.round(b.x * TILE_SIZE - TILE_SIZE / 2);
      const by = Math.round(b.y * TILE_SIZE - TILE_SIZE / 2 - arcHeight);
      ctx.drawImage(atlas.bomb, frame * 64, 0, 64, 64, bx, by, TILE_SIZE, TILE_SIZE);

      const sparkFrame = Math.floor((this.timeMs / 1000) * 16) % 8;
      ctx.drawImage(atlas.fuseSpark, sparkFrame * 32, 0, 32, 32, bx + 20, by - 4, 32, 32);
    }

    // 7. Foreground PixelFX
    for (const fx of vfx.items) {
      this.drawAsepriteAt(ctx, fx.sheet, fx.elapsedMs, fx.wx, fx.wy, fx.scale);
    }

    // 8. Floating pixel popups
    for (const ft of vfx.floatingTexts) {
      const t = Math.min(1, ft.elapsedMs / ft.durationMs);
      const fy = Math.round(ft.wy - t * 28);
      ctx.save();
      ctx.globalAlpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
      ctx.font = 'bold 11px "Press Start 2P", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#000000";
      ctx.fillText(ft.text, Math.round(ft.wx) + 2, fy + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.wx), fy);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    atlas: AssetAtlas,
    isLocal: boolean
  ): void {
    // Invulnerability blink
    if (p.invulnMs > 0 && Math.floor(this.timeMs / 75) % 2 === 0) {
      return;
    }

    const cx = Math.round(p.x * TILE_SIZE);
    const footY = Math.round(p.y * TILE_SIZE + 16);

    // Player ring under feet
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, footY - 2, isLocal ? 20 : 16, isLocal ? 8 : 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = isLocal ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.28)";
    ctx.fill();
    ctx.lineWidth = isLocal ? 2.5 : 1.8;
    ctx.strokeStyle = p.ringColor;
    ctx.stroke();
    ctx.restore();

    const sprites = atlas.characters[p.characterId] ?? Object.values(atlas.characters)[0];
    if (sprites) {
      const sheet = p.moving ? sprites.walk : sprites.idle;
      const fps = p.moving ? 10 : 5;
      const frame = Math.floor((this.timeMs / 1000) * fps + p.slotIndex * 2) % 8;
      const row = DIR_ROW[p.dir];
      const drawW = 64;
      const drawH = 64;
      // Align footY=58 inside 64x64 cell to footY
      const dx = Math.round(cx - drawW / 2);
      const dy = Math.round(footY - 58);
      ctx.drawImage(sheet, frame * 64, row * 64, 64, 64, dx, dy, drawW, drawH);
    }

    // Active Shield loop aura
    if (p.hasShield) {
      this.drawAsepriteAt(ctx, atlas.fx.shieldLoop, this.timeMs, cx, footY - 26, 0.85, true);
    }

    // Username pixel pill + HP hearts above head
    ctx.save();
    ctx.font = 'bold 10px "Silkscreen", monospace';
    const label = p.isBot ? `${p.name} [B]` : p.name;
    const tw = ctx.measureText(label).width;
    const pw = Math.max(tw + 10, p.maxHp * 10 + 6);
    const px = Math.round(cx - pw / 2);
    const py = Math.round(footY - 74);
    ctx.fillStyle = isLocal ? "rgba(8, 12, 23, 0.9)" : "rgba(8, 12, 23, 0.75)";
    ctx.fillRect(px, py, pw, 14);
    ctx.strokeStyle = p.ringColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, pw, 14);
    ctx.fillStyle = "#F8FAFC";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, cx, py + 7);

    // Tiny pixel heart pips under name tag
    const heartW = 7;
    const gap = 3;
    const totalHW = p.maxHp * heartW + (p.maxHp - 1) * gap;
    const hx0 = Math.round(cx - totalHW / 2);
    const hy = py + 16;
    for (let i = 0; i < p.maxHp; i++) {
      const filled = i < p.hp;
      ctx.fillStyle = "#000000";
      ctx.fillRect(hx0 + i * (heartW + gap) - 1, hy - 1, heartW + 2, 6);
      ctx.fillStyle = filled ? "#EF4444" : "#334155";
      ctx.fillRect(hx0 + i * (heartW + gap), hy, heartW, 4);
    }
    ctx.restore();
  }

  private drawAsepriteAt(
    ctx: CanvasRenderingContext2D,
    sheet: AsepriteSheet,
    elapsedMs: number,
    wx: number,
    wy: number,
    scale = 1,
    loop = false
  ): void {
    if (sheet.frames.length === 0) return;
    let idx = Math.floor((elapsedMs / 1000) * sheet.fps);
    if (loop) {
      idx = idx % sheet.frames.length;
    } else if (idx >= sheet.frames.length) {
      return;
    }
    const f = sheet.frames[idx]!.frame;
    const dw = Math.round(f.w * scale);
    const dh = Math.round(f.h * scale);
    const dx = Math.round(wx - sheet.pivot[0] * scale);
    const dy = Math.round(wy - sheet.pivot[1] * scale);
    ctx.drawImage(sheet.image, f.x, f.y, f.w, f.h, dx, dy, dw, dh);
  }
}
