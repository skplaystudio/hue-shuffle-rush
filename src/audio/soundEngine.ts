export type SoundEffect =
  | 'pick'
  | 'drop'
  | 'pour'
  | 'invalid'
  | 'tubeComplete'
  | 'win'
  | 'coin'
  | 'tap'
  | 'reveal';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private soundEnabled = true;
  private musicEnabled = false;
  private hapticsEnabled = true;
  private paused = false;
  private musicTimer: number | null = null;
  private musicStep = 0;

  public configure(opts: { sound: boolean; music: boolean; haptics: boolean }) {
    this.soundEnabled = opts.sound;
    this.musicEnabled = opts.music;
    this.hapticsEnabled = opts.haptics;
    this.syncMusicState();
  }

  public unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended' && !this.paused) {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this.syncMusicState();
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.stopMusicLoop();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      if (this.ctx && this.ctx.state === 'suspended' && this.unlocked) {
        this.ctx.resume().catch(() => {});
      }
      this.syncMusicState();
    }
  }

  private syncMusicState() {
    if (this.musicEnabled && this.unlocked && !this.paused) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  private startMusicLoop() {
    if (this.musicTimer !== null || !this.ctx) return;
    // Soft pentatonic ambient chords & plucks
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    const pattern = [0, 2, 4, 3, 1, 2, 5, 3];
    const playStep = () => {
      if (!this.ctx || !this.musicEnabled || this.paused || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = scale[pattern[this.musicStep % pattern.length]];
      this.musicStep += 1;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.025, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, 700);
  }

  private stopMusicLoop() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public vibrate(pattern: number | number[]) {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported webviews
      }
    }
  }

  public play(effect: SoundEffect) {
    if (effect === 'pick') this.vibrate(12);
    else if (effect === 'drop') this.vibrate(16);
    else if (effect === 'tubeComplete') this.vibrate(22);
    else if (effect === 'invalid') this.vibrate(28);
    else if (effect === 'win') this.vibrate([20, 45, 28]);

    if (!this.soundEnabled || !this.unlocked || !this.ctx || this.paused) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const ctx = this.ctx;
    const now = ctx.currentTime;

    switch (effect) {
      case 'tap': {
        this.tone(ctx, now, 'sine', 640, 480, 0.055, 0.08);
        break;
      }
      case 'pick': {
        this.tone(ctx, now, 'triangle', 420, 680, 0.09, 0.14);
        break;
      }
      case 'drop': {
        this.tone(ctx, now, 'sine', 540, 290, 0.11, 0.16);
        this.tone(ctx, now + 0.04, 'triangle', 320, 440, 0.07, 0.08);
        break;
      }
      case 'pour': {
        // Liquid bubbling pour sound
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.065;
          const base = 360 + i * 75;
          this.tone(ctx, t, 'sine', base, base + 140, 0.07, 0.09);
        }
        break;
      }
      case 'invalid': {
        this.tone(ctx, now, 'sawtooth', 175, 130, 0.14, 0.08);
        this.tone(ctx, now + 0.07, 'sawtooth', 145, 110, 0.12, 0.06);
        break;
      }
      case 'reveal': {
        this.tone(ctx, now, 'triangle', 520, 880, 0.12, 0.12);
        break;
      }
      case 'tubeComplete': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          this.tone(ctx, now + idx * 0.055, 'triangle', n, n, 0.16, 0.13);
        });
        break;
      }
      case 'coin': {
        this.tone(ctx, now, 'sine', 987.77, 987.77, 0.08, 0.12);
        this.tone(ctx, now + 0.065, 'sine', 1318.51, 1318.51, 0.18, 0.14);
        break;
      }
      case 'win': {
        const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        fanfare.forEach((n, idx) => {
          this.tone(ctx, now + idx * 0.085, 'triangle', n, n * 1.01, 0.28, 0.16);
        });
        break;
      }
    }
  }

  private tone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const soundEngine = new SoundEngine();
