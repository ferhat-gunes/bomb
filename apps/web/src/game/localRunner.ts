import {
  BotDifficulty,
  BotMemory,
  CHARACTERS,
  FIXED_DT,
  GameState,
  MapId,
  MatchParticipantInit,
  PlayerInput,
  computeBotInput,
  createBotMemory,
  createMatchState,
  stepGameState,
} from "@bomb/shared";
import { AssetAtlas } from "./assets.js";
import { InputController, JoystickVisual } from "./controls.js";
import { GameRenderer } from "./renderer.js";
import { sound } from "./sound.js";
import { VfxManager } from "./vfx.js";

export interface LocalMatchConfig {
  playerName: string;
  characterId: string;
  mapId: MapId;
  botCount: number;
  botDifficulty: BotDifficulty;
}

export class LocalMatchRunner {
  readonly state: GameState;
  readonly localPlayerId = "local";
  private botMemories: Record<string, BotMemory> = {};
  private renderer = new GameRenderer();
  private vfx = new VfxManager();
  private inputCtrl: InputController;
  private rafId = 0;
  private lastTs = 0;
  private accumulator = 0;
  private hudTimer = 0;
  private spectateIdx = 0;
  private finishNotified = false;
  private cleanupInput?: () => void;

  constructor(
    private cfg: LocalMatchConfig,
    private canvas: HTMLCanvasElement,
    private touchRoot: HTMLElement,
    private atlas: AssetAtlas,
    private callbacks: {
      onHudUpdate: (state: GameState, spectatingName: string | null) => void;
      onMatchEnd: (state: GameState) => void;
      onJoystickChange: (vis: JoystickVisual) => void;
    }
  ) {
    const botPool = CHARACTERS.filter((c) => c.id !== cfg.characterId);
    const participants: MatchParticipantInit[] = [
      { id: this.localPlayerId, name: cfg.playerName, characterId: cfg.characterId, isBot: false },
    ];
    for (let i = 0; i < cfg.botCount; i++) {
      const charMeta = botPool[i % botPool.length]!;
      const botId = `bot_${i + 1}`;
      participants.push({
        id: botId,
        name: charMeta.name,
        characterId: charMeta.id,
        isBot: true,
        botDifficulty: cfg.botDifficulty,
      });
      this.botMemories[botId] = createBotMemory();
    }

    this.state = createMatchState({ mapId: cfg.mapId, participants, endOnHumanDeath: true });
    this.inputCtrl = new InputController({
      onSpectateNext: () => this.cycleSpectate(),
      onJoystickChange: callbacks.onJoystickChange,
    });
  }

  start(): void {
    this.cleanupInput = this.inputCtrl.attach(this.touchRoot);
    this.renderer.resetCamera();
    this.callbacks.onHudUpdate(this.state, null);
    this.lastTs = performance.now();
    const loop = (now: number) => {
      const dtMs = Math.min(50, Math.max(0, now - this.lastTs));
      this.lastTs = now;
      this.accumulator += dtMs / 1000;

      while (this.accumulator >= FIXED_DT) {
        const inputs: Record<string, PlayerInput> = {};
        const local = this.state.players.find((p) => p.id === this.localPlayerId);
        if (local?.alive) {
          inputs[this.localPlayerId] = this.inputCtrl.pollInput();
        }
        for (const p of this.state.players) {
          if (p.isBot && p.alive) {
            const mem = this.botMemories[p.id];
            if (mem) inputs[p.id] = computeBotInput(this.state, p.id, mem);
          }
        }
        stepGameState(this.state, inputs, FIXED_DT);
        this.vfx.processEvents(this.state.events, this.atlas, this.localPlayerId);
        this.accumulator -= FIXED_DT;
      }

      this.vfx.update(dtMs);
      this.drawFrame(dtMs);

      this.hudTimer += dtMs;
      if (this.hudTimer >= 66) {
        this.hudTimer = 0;
        this.callbacks.onHudUpdate(this.state, this.getSpectatingName());
      }

      if (this.state.phase === "finished" && !this.finishNotified) {
        this.finishNotified = true;
        if (this.state.winnerId === this.localPlayerId) {
          sound.victory();
        } else {
          sound.defeat();
        }
        this.callbacks.onHudUpdate(this.state, null);
        this.callbacks.onMatchEnd(this.state);
      }

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  triggerBomb(): void {
    this.inputCtrl.triggerTouchBomb();
  }

  cycleSpectate(): void {
    const living = this.state.players.filter((p) => p.alive && p.id !== this.localPlayerId);
    if (living.length > 0) {
      this.spectateIdx = (this.spectateIdx + 1) % living.length;
    }
  }

  private getSpectatingName(): string | null {
    if (this.state.endOnHumanDeath || this.state.phase !== "playing") return null;
    const local = this.state.players.find((p) => p.id === this.localPlayerId);
    if (local?.alive) return null;
    const living = this.state.players.filter((p) => p.alive);
    if (living.length === 0) return null;
    return living[this.spectateIdx % living.length]?.name ?? null;
  }

  private drawFrame(dtMs: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderer.render(
      ctx,
      w,
      h,
      this.state,
      this.atlas,
      this.vfx,
      this.localPlayerId,
      this.spectateIdx,
      dtMs
    );
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.cleanupInput?.();
  }
}
