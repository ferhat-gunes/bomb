import { GameEvent, PowerupType, TILE_SIZE } from "@bomb/shared";
import { AsepriteSheet, AssetAtlas } from "./assets.js";
import { sound } from "./sound.js";

export interface ActiveVfx {
  sheet: AsepriteSheet;
  wx: number; // world pixel x
  wy: number; // world pixel y
  elapsedMs: number;
  scale: number;
}

export interface FloatingText {
  text: string;
  color: string;
  wx: number;
  wy: number;
  elapsedMs: number;
  durationMs: number;
}

const POWERUP_LABELS: Record<PowerupType, { text: string; color: string }> = {
  bomb_up: { text: "+1 BOMBA", color: "#38BDF8" },
  fire_up: { text: "+1 ALEV", color: "#FB923C" },
  speed_up: { text: "+HIZ", color: "#FACC15" },
  kick: { text: "TEKME!", color: "#34D399" },
  shield: { text: "KALKAN!", color: "#67E8F9" },
};

export class VfxManager {
  items: ActiveVfx[] = [];
  floatingTexts: FloatingText[] = [];
  shakeTrauma = 0;

  spawnPopup(text: string, color: string, tx: number, ty: number): void {
    this.floatingTexts.push({
      text,
      color,
      wx: (tx + 0.5) * TILE_SIZE,
      wy: ty * TILE_SIZE + 12,
      elapsedMs: 0,
      durationMs: 900,
    });
  }

  spawn(sheet: AsepriteSheet, tx: number, ty: number, scale = 1): void {
    this.items.push({
      sheet,
      wx: (tx + 0.5) * TILE_SIZE,
      wy: (ty + 0.5) * TILE_SIZE,
      elapsedMs: 0,
      scale,
    });
  }

  processEvents(events: GameEvent[], atlas: AssetAtlas, localPlayerId?: string): void {
    for (const ev of events) {
      switch (ev.type) {
        case "countdown":
          sound.countdown(ev.value);
          break;
        case "bomb_placed":
          if (!localPlayerId || ev.playerId === localPlayerId) {
            sound.placeBomb();
          }
          break;
        case "bomb_kicked":
          sound.bombKick();
          break;
        case "bomb_exploded":
          sound.explosion(ev.chain);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + (ev.chain ? 0.55 : 0.38));
          this.spawn(atlas.fx.blastImpact, ev.tx, ev.ty, 0.9);
          break;
        case "block_destroyed":
          this.spawn(atlas.fx.blockShatter, ev.tx, ev.ty, 0.95);
          break;
        case "powerup_pickup": {
          sound.powerup();
          this.spawn(atlas.fx.pickupSparkle, ev.tx, ev.ty, 1.0);
          if (ev.bonus) {
            this.spawnPopup("+25 PUAN", "#FDE047", ev.tx, ev.ty);
          } else {
            const lbl = POWERUP_LABELS[ev.powerup];
            this.spawnPopup(lbl.text, lbl.color, ev.tx, ev.ty);
          }
          break;
        }
        case "shield_break":
          sound.shieldBreak();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
          this.spawn(atlas.fx.shieldBreak, ev.tx, ev.ty, 1.0);
          this.spawnPopup("KALKAN!", "#67E8F9", ev.tx, ev.ty);
          break;
        case "player_damaged":
          sound.hurt();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
          this.spawn(atlas.fx.blastImpact, ev.tx, ev.ty, 0.75);
          this.spawnPopup("-1 ♥", "#EF4444", ev.tx, ev.ty);
          break;
        case "player_eliminated":
          sound.elimination();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
          this.spawn(atlas.fx.eliminationPoof, ev.tx, ev.ty, 1.1);
          break;
        case "sudden_death_drop":
          sound.suddenDeath();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
          this.spawn(atlas.fx.blockShatter, ev.tx, ev.ty, 0.85);
          break;
      }
    }
  }

  update(dtMs: number): void {
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dtMs / 360);
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i]!;
      item.elapsedMs += dtMs;
      const totalMs = (item.sheet.frames.length / item.sheet.fps) * 1000;
      if (item.elapsedMs >= totalMs) {
        this.items.splice(i, 1);
      }
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i]!;
      ft.elapsedMs += dtMs;
      if (ft.elapsedMs >= ft.durationMs) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  getShakeOffset(): { sx: number; sy: number } {
    if (this.shakeTrauma <= 0.01) return { sx: 0, sy: 0 };
    const mag = this.shakeTrauma * this.shakeTrauma * 10;
    return {
      sx: (Math.random() * 2 - 1) * mag,
      sy: (Math.random() * 2 - 1) * mag,
    };
  }
}
