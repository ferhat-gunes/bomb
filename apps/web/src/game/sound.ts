const MUTE_KEY = "bomb_muted";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== "undefined") {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol = 0.14, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  }

  private noise(dur: number, vol = 0.2, cutoff = 900, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const sampleCount = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, t0);
    filter.frequency.exponentialRampToValueAtTime(80, t0 + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  uiClick(): void {
    this.tone(520, 740, 0.055, "square", 0.07);
  }

  placeBomb(): void {
    this.tone(190, 95, 0.09, "triangle", 0.16);
  }

  bombKick(): void {
    this.tone(140, 320, 0.08, "square", 0.11);
  }

  explosion(chain = false): void {
    this.noise(chain ? 0.36 : 0.28, chain ? 0.24 : 0.2, chain ? 1200 : 850);
    this.tone(chain ? 150 : 120, 34, 0.25, "sawtooth", 0.16);
  }

  powerup(): void {
    this.tone(440, 587, 0.07, "square", 0.1, 0);
    this.tone(587, 880, 0.1, "square", 0.1, 0.06);
  }

  shieldBreak(): void {
    this.tone(920, 220, 0.18, "sawtooth", 0.13);
    this.noise(0.12, 0.12, 2400);
  }

  hurt(): void {
    this.tone(330, 140, 0.15, "sawtooth", 0.14);
    this.noise(0.08, 0.1, 1400);
  }

  elimination(): void {
    this.tone(392, 294, 0.11, "square", 0.12, 0);
    this.tone(294, 175, 0.18, "square", 0.12, 0.1);
  }

  countdown(value: number): void {
    if (value > 0) {
      this.tone(440, 440, 0.11, "square", 0.11);
    } else {
      this.tone(880, 1046, 0.22, "square", 0.14);
    }
  }

  suddenDeath(): void {
    this.noise(0.16, 0.16, 600);
    this.tone(110, 55, 0.15, "sawtooth", 0.14);
  }

  victory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.tone(n, n, i === 3 ? 0.32 : 0.11, "square", 0.12, i * 0.1));
  }

  defeat(): void {
    const notes = [392, 349, 311, 261];
    notes.forEach((n, i) => this.tone(n, n, i === 3 ? 0.35 : 0.13, "sawtooth", 0.1, i * 0.11));
  }
}

export const sound = new SoundEngine();
