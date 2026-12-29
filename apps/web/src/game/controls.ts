import { PlayerInput } from "@bomb/shared";

export interface JoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  curX: number;
  curY: number;
}

export class InputController {
  private keyStackX: number[] = [];
  private keyStackY: number[] = [];
  private keyBombQueued = false;
  private touchBombQueued = false;
  private seq = 0;

  private touchId: number | null = null;
  private touchOriginX = 0;
  private touchOriginY = 0;
  private touchX = 0;
  private touchY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchStartTime = 0;
  private touchMaxDrift = 0;
  private lastTapTime = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  private onSpectateNext?: () => void;
  private onJoystickChange?: (vis: JoystickVisual) => void;

  constructor(opts?: {
    onSpectateNext?: () => void;
    onJoystickChange?: (vis: JoystickVisual) => void;
  }) {
    this.onSpectateNext = opts?.onSpectateNext;
    this.onJoystickChange = opts?.onJoystickChange;
  }

  attach(targetEl: HTMLElement): () => void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", " "].includes(e.key) || e.code === "Space") {
        e.preventDefault();
      }
      if (e.repeat) return;

      switch (e.code) {
        case "ArrowLeft":
        case "KeyA":
          this.pushUnique(this.keyStackX, -1);
          break;
        case "ArrowRight":
        case "KeyD":
          this.pushUnique(this.keyStackX, 1);
          break;
        case "ArrowUp":
        case "KeyW":
          this.pushUnique(this.keyStackY, -1);
          break;
        case "ArrowDown":
        case "KeyS":
          this.pushUnique(this.keyStackY, 1);
          break;
        case "Space":
          this.keyBombQueued = true;
          break;
        case "Tab":
          e.preventDefault();
          this.onSpectateNext?.();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case "ArrowLeft":
        case "KeyA":
          this.removeVal(this.keyStackX, -1);
          break;
        case "ArrowRight":
        case "KeyD":
          this.removeVal(this.keyStackX, 1);
          break;
        case "ArrowUp":
        case "KeyW":
          this.removeVal(this.keyStackY, -1);
          break;
        case "ArrowDown":
        case "KeyS":
          this.removeVal(this.keyStackY, 1);
          break;
      }
    };

    const onBlur = () => {
      this.keyStackX = [];
      this.keyStackY = [];
      this.resetTouch();
    };

    const onDblClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-bomb-btn]") || target?.closest("button")) return;
      this.keyBombQueued = true;
    };

    const onTouchStart = (e: TouchEvent) => {
      // Ignore touches originating on buttons
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-bomb-btn]") || target?.closest("button")) return;
      const t = e.changedTouches[0];
      if (!t) return;

      if (this.touchId !== null) return;
      this.touchId = t.identifier;
      this.touchStartTime = performance.now();
      this.touchMaxDrift = 0;
      this.touchOriginX = t.clientX;
      this.touchOriginY = t.clientY;
      this.touchX = t.clientX;
      this.touchY = t.clientY;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.emitJoystick();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (this.touchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i]!;
        if (t.identifier === this.touchId) {
          e.preventDefault();
          this.touchX = t.clientX;
          this.touchY = t.clientY;
          const dx = t.clientX - this.touchOriginX;
          const dy = t.clientY - this.touchOriginY;
          const dist = Math.hypot(dx, dy);
          if (dist > this.touchMaxDrift) this.touchMaxDrift = dist;
          const MAX_JOYSTICK_RADIUS = 38;
          if (dist < 8) {
            this.touchMoveX = 0;
            this.touchMoveY = 0;
          } else {
            // Crisp 4-way dominant axis snap for Bomberman precision
            if (Math.abs(dx) >= Math.abs(dy)) {
              this.touchMoveX = Math.sign(dx);
              this.touchMoveY = 0;
            } else {
              this.touchMoveX = 0;
              this.touchMoveY = Math.sign(dy);
            }
            // Pull origin behind thumb so turning around corners is instantaneous
            if (dist > MAX_JOYSTICK_RADIUS) {
              const scale = MAX_JOYSTICK_RADIUS / dist;
              this.touchOriginX = t.clientX - dx * scale;
              this.touchOriginY = t.clientY - dy * scale;
            }
          }
          this.emitJoystick();
          break;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (this.touchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i]!;
        if (t.identifier === this.touchId) {
          const now = performance.now();
          const dur = now - this.touchStartTime;
          if (dur < 160 && this.touchMaxDrift < 10) {
            if (now - this.lastTapTime < 280 && Math.hypot(t.clientX - this.lastTapX, t.clientY - this.lastTapY) < 32) {
              this.triggerTouchBomb();
              this.lastTapTime = 0;
            } else {
              this.lastTapTime = now;
              this.lastTapX = t.clientX;
              this.lastTapY = t.clientY;
            }
          } else {
            this.lastTapTime = 0;
          }
          this.resetTouch();
          break;
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    targetEl.addEventListener("dblclick", onDblClick);
    targetEl.addEventListener("touchstart", onTouchStart, { passive: true });
    targetEl.addEventListener("touchmove", onTouchMove, { passive: false });
    targetEl.addEventListener("touchend", onTouchEnd);
    targetEl.addEventListener("touchcancel", onTouchEnd);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      targetEl.removeEventListener("dblclick", onDblClick);
      targetEl.removeEventListener("touchstart", onTouchStart);
      targetEl.removeEventListener("touchmove", onTouchMove);
      targetEl.removeEventListener("touchend", onTouchEnd);
      targetEl.removeEventListener("touchcancel", onTouchEnd);
    };
  }

  triggerTouchBomb(): void {
    this.touchBombQueued = true;
    try {
      navigator.vibrate?.(25);
    } catch {
      // ignore unsupported
    }
  }

  pollInput(): PlayerInput {
    this.seq++;
    const kx = this.keyStackX[this.keyStackX.length - 1] ?? 0;
    const ky = this.keyStackY[this.keyStackY.length - 1] ?? 0;

    let moveX = kx !== 0 || ky !== 0 ? kx : this.touchMoveX;
    let moveY = kx !== 0 || ky !== 0 ? ky : this.touchMoveY;
    // Prefer single dominant axis if both keys held unless corner-sliding naturally
    if (kx !== 0 && ky !== 0) {
      moveX = kx;
      moveY = ky;
    }

    const placeBomb = this.keyBombQueued || this.touchBombQueued;
    this.keyBombQueued = false;
    this.touchBombQueued = false;

    return { seq: this.seq, moveX, moveY, placeBomb };
  }

  private resetTouch(): void {
    this.touchId = null;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.emitJoystick();
  }

  private emitJoystick(): void {
    this.onJoystickChange?.({
      active: this.touchId !== null,
      originX: this.touchOriginX,
      originY: this.touchOriginY,
      curX: this.touchX,
      curY: this.touchY,
    });
  }

  private pushUnique(arr: number[], v: number): void {
    const idx = arr.indexOf(v);
    if (idx !== -1) arr.splice(idx, 1);
    arr.push(v);
  }

  private removeVal(arr: number[], v: number): void {
    const idx = arr.indexOf(v);
    if (idx !== -1) arr.splice(idx, 1);
  }
}
