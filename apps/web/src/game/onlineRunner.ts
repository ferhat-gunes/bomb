import {
  ClientToRoomMsg,
  FIXED_DT,
  GameState,
  PlayerInput,
  stepGameState,
} from "@bomb/shared";
import { AssetAtlas } from "./assets.js";
import { InputController, JoystickVisual } from "./controls.js";
import { GameRenderer } from "./renderer.js";
import { sound } from "./sound.js";
import { VfxManager } from "./vfx.js";

export class OnlineMatchRunner {
  private displayState: GameState;
  private targetPlayers: Record<string, { x: number; y: number }> = {};
  private renderer = new GameRenderer();
  private vfx = new VfxManager();
  private inputCtrl: InputController;
  private rafId = 0;
  private lastTs = 0;
  private accumulator = 0;
  private hudTimer = 0;
  private sendTimer = 0;
  private pingTimer = 0;
  private spectateIdx = 0;
  private lastEventTick = -1;
  private finishNotified = false;
  private cleanupInput?: () => void;
  private lastInput: PlayerInput = { seq: 0, moveX: 0, moveY: 0, placeBomb: false };

  constructor(
    initialState: GameState,
    private readonly localPlayerId: string,
    private readonly getWs: () => WebSocket | null,
    private canvas: HTMLCanvasElement,
    private touchRoot: HTMLElement,
    private atlas: AssetAtlas,
    private callbacks: {
      onHudUpdate: (state: GameState, spectatingName: string | null) => void;
      onMatchEnd: (state: GameState) => void;
      onJoystickChange: (vis: JoystickVisual) => void;
      onPingUpdate: (ms: number) => void;
    }
  ) {
    this.displayState = structuredClone(initialState);
    for (const p of initialState.players) {
      this.targetPlayers[p.id] = { x: p.x, y: p.y };
    }
    this.inputCtrl = new InputController({
      onSpectateNext: () => this.cycleSpectate(),
      onJoystickChange: callbacks.onJoystickChange,
    });
  }

  start(): void {
    this.cleanupInput = this.inputCtrl.attach(this.touchRoot);
    this.renderer.resetCamera();
    this.callbacks.onHudUpdate(this.displayState, null);
    this.lastTs = performance.now();

    const loop = (now: number) => {
      const dtMs = Math.min(50, Math.max(0, now - this.lastTs));
      this.lastTs = now;
      this.accumulator += dtMs / 1000;

      while (this.accumulator >= FIXED_DT) {
        const local = this.displayState.players.find((p) => p.id === this.localPlayerId);
        const inp = local?.alive ? this.inputCtrl.pollInput() : { seq: 0, moveX: 0, moveY: 0, placeBomb: false };

        const dirChanged = inp.moveX !== this.lastInput.moveX || inp.moveY !== this.lastInput.moveY;
        this.lastInput = inp;

        if (local?.alive && (inp.placeBomb || dirChanged || this.sendTimer >= 33)) {
          this.sendInput(inp);
          this.sendTimer = 0;
        }

        // Client-side prediction for local player only during active playing phase
        if (this.displayState.phase === "playing" && local?.alive) {
          stepGameState(this.displayState, { [this.localPlayerId]: { ...inp, placeBomb: false } }, FIXED_DT);
          // Re-assert remote players to interpolation targets so local step doesn't drift them
          for (const p of this.displayState.players) {
            if (p.id !== this.localPlayerId && this.targetPlayers[p.id]) {
              const t = this.targetPlayers[p.id]!;
              const alpha = 0.25;
              p.x += (t.x - p.x) * alpha;
              p.y += (t.y - p.y) * alpha;
            }
          }
        }
        this.accumulator -= FIXED_DT;
      }

      this.sendTimer += dtMs;
      this.pingTimer += dtMs;
      if (this.pingTimer >= 3000) {
        this.pingTimer = 0;
        const ws = this.getWs();
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping", t: Math.round(performance.now()) } satisfies ClientToRoomMsg));
        }
      }

      this.vfx.update(dtMs);
      this.drawFrame(dtMs);

      this.hudTimer += dtMs;
      if (this.hudTimer >= 66) {
        this.hudTimer = 0;
        this.callbacks.onHudUpdate(this.displayState, this.getSpectatingName());
      }

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  applyServerSnapshot(serverState: GameState, isEnd = false): void {
    // Save local predicted coords before replacing
    const prevLocal = this.displayState.players.find((p) => p.id === this.localPlayerId);
    const prevRemotes: Record<string, { x: number; y: number }> = {};
    for (const p of this.displayState.players) {
      prevRemotes[p.id] = { x: p.x, y: p.y };
    }

    const events = serverState.events;
    this.displayState = structuredClone(serverState);

    // Reconcile local & interpolate remotes
    for (const p of this.displayState.players) {
      this.targetPlayers[p.id] = { x: p.x, y: p.y };
      if (p.id === this.localPlayerId && prevLocal && p.alive && serverState.phase === "playing") {
        const err = Math.hypot(p.x - prevLocal.x, p.y - prevLocal.y);
        if (err < 0.75) {
          p.x = prevLocal.x + (p.x - prevLocal.x) * 0.3;
          p.y = prevLocal.y + (p.y - prevLocal.y) * 0.3;
        }
      } else if (p.id !== this.localPlayerId && prevRemotes[p.id]) {
        const prev = prevRemotes[p.id]!;
        if (Math.hypot(p.x - prev.x, p.y - prev.y) < 1.5) {
          p.x = prev.x + (p.x - prev.x) * 0.35;
          p.y = prev.y + (p.y - prev.y) * 0.35;
        }
      }
    }

    if (serverState.tick > this.lastEventTick && events.length > 0) {
      this.lastEventTick = serverState.tick;
      this.vfx.processEvents(events, this.atlas, this.localPlayerId);
    }

    if (isEnd && !this.finishNotified) {
      this.finishNotified = true;
      if (this.displayState.winnerId === this.localPlayerId) {
        sound.victory();
      } else {
        sound.defeat();
      }
      this.callbacks.onHudUpdate(this.displayState, null);
      this.callbacks.onMatchEnd(this.displayState);
    }
  }

  handlePong(sentAt: number): void {
    const rtt = Math.max(1, Math.round(performance.now() - sentAt));
    this.callbacks.onPingUpdate(rtt);
  }

  triggerBomb(): void {
    this.inputCtrl.triggerTouchBomb();
  }

  cycleSpectate(): void {
    const living = this.displayState.players.filter((p) => p.alive && p.id !== this.localPlayerId);
    if (living.length > 0) {
      this.spectateIdx = (this.spectateIdx + 1) % living.length;
    }
  }

  private sendInput(input: PlayerInput): void {
    const ws = this.getWs();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "input", input } satisfies ClientToRoomMsg));
  }

  private getSpectatingName(): string | null {
    const local = this.displayState.players.find((p) => p.id === this.localPlayerId);
    if (local?.alive) return null;
    const living = this.displayState.players.filter((p) => p.alive);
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
      this.displayState,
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
