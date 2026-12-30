class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.muted = window.localStorage.getItem('sts_muted') === '1';
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('sts_muted', value ? '1' : '0');
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  playDragTick(area: number): void {
    // Soft marimba-like wooden tick scaling gently with selected area
    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const freq = pentatonic[Math.min(pentatonic.length - 1, Math.max(0, area - 1))];
    this.playTone(freq, 0.055, 'triangle', 0.045);
  }

  playPlaceValid(combo: number, isMultiplier: boolean): void {
    const scale = [329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
    const root = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.playTone(root, 0.16, 'sine', 0.09);
    this.playTone(root * 1.5, 0.18, 'triangle', 0.045, 0.025);
    if (isMultiplier) {
      this.playTone(root * 2, 0.22, 'sine', 0.06, 0.06);
    }
  }

  playInvalid(): void {
    this.playTone(155, 0.11, 'triangle', 0.075);
    this.playTone(124, 0.14, 'sine', 0.06, 0.045);
  }

  playRemove(): void {
    this.playTone(280, 0.08, 'sine', 0.05);
    this.playTone(220, 0.08, 'sine', 0.04, 0.03);
  }

  playHint(): void {
    this.playTone(523.25, 0.12, 'sine', 0.06);
    this.playTone(659.25, 0.18, 'triangle', 0.055, 0.07);
  }

  playVictory(): void {
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((freq, i) => {
      this.playTone(freq, 0.28, i % 2 === 0 ? 'sine' : 'triangle', 0.085, i * 0.065);
    });
  }
}

export const soundEngine = new SoundEngine();
