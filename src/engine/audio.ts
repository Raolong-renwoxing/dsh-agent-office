const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
const STORAGE_KEY = 'dsh-agent-foundry:muted';

/**
 * Zero-asset Web Audio 8-bit Chiptune & retro RPG sound synthesizer.
 */
export class FoundryAudio {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private lastTypeAt = 0;

  constructor() {
    let savedMuted = false;
    try {
      savedMuted = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      savedMuted = false;
    }
    this.muted = savedMuted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      }
    } catch {
      // ignore storage failure
    }
  }

  unlock(): void {
    this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    durationSec: number,
    opts?: { type?: OscillatorType; gain?: number; delaySec?: number; glideTo?: number },
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') return;
    const now = ctx.currentTime + (opts?.delaySec ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts?.type ?? 'square';
    osc.frequency.setValueAtTime(freq, now);
    if (opts?.glideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.glideTo), now + durationSec);
    }
    const peak = opts?.gain ?? 0.04;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playTypingTick(): void {
    const now = performance.now();
    if (now - this.lastTypeAt < 95) return;
    this.lastTypeAt = now;
    const freq = 640 + Math.random() * 240;
    this.tone(freq, 0.032, { type: 'square', gain: 0.014 });
  }

  playToolCall(index = 0): void {
    const freq = PENTATONIC_HZ[Math.abs(index) % PENTATONIC_HZ.length];
    this.tone(freq, 0.09, { type: 'square', gain: 0.028 });
    this.tone(freq * 1.5, 0.08, { type: 'triangle', gain: 0.03, delaySec: 0.04 });
  }

  playToolResult(ok: boolean): void {
    if (ok) {
      // Classic 8-bit coin/pickup bling!
      this.tone(987.77, 0.07, { type: 'square', gain: 0.026 });
      this.tone(1318.5, 0.14, { type: 'square', gain: 0.028, delaySec: 0.055 });
    } else {
      // Retro damage / error buzz
      this.tone(220, 0.12, { type: 'sawtooth', gain: 0.04, glideTo: 110 });
      this.tone(146.8, 0.18, { type: 'square', gain: 0.035, delaySec: 0.09, glideTo: 92 });
    }
  }

  playApprovalAlert(): void {
    // Urgent arcade double-chime
    this.tone(587.33, 0.12, { type: 'square', gain: 0.038 });
    this.tone(880.0, 0.16, { type: 'square', gain: 0.04, delaySec: 0.12 });
    this.tone(587.33, 0.12, { type: 'square', gain: 0.035, delaySec: 0.28 });
    this.tone(880.0, 0.2, { type: 'square', gain: 0.04, delaySec: 0.4 });
  }

  playStamp(allow: boolean): void {
    if (allow) {
      // Heavy stamp thunk + triumphant 8-bit triad
      this.tone(130, 0.08, { type: 'triangle', gain: 0.065, glideTo: 55 });
      this.tone(523.25, 0.11, { type: 'square', gain: 0.032, delaySec: 0.05 });
      this.tone(659.25, 0.11, { type: 'square', gain: 0.032, delaySec: 0.11 });
      this.tone(1046.5, 0.24, { type: 'square', gain: 0.036, delaySec: 0.17 });
    } else {
      this.tone(175, 0.12, { type: 'sawtooth', gain: 0.045, glideTo: 98 });
      this.tone(123.47, 0.22, { type: 'square', gain: 0.04, delaySec: 0.1, glideTo: 73 });
    }
  }

  playCompaction(): void {
    // Vacuum chomp rumble + bright Tome sparkle
    this.tone(240, 0.36, { type: 'sawtooth', gain: 0.035, glideTo: 65 });
    this.tone(523.25, 0.12, { type: 'triangle', gain: 0.04, delaySec: 0.26 });
    this.tone(783.99, 0.12, { type: 'triangle', gain: 0.04, delaySec: 0.34 });
    this.tone(1046.5, 0.26, { type: 'square', gain: 0.032, delaySec: 0.42 });
  }

  playPaperPlane(): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') return;
    const dur = 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playTurnComplete(): void {
    // Classic 8-bit RPG Quest Clear fanfare!
    this.tone(523.25, 0.1, { type: 'square', gain: 0.032 });
    this.tone(659.25, 0.1, { type: 'square', gain: 0.032, delaySec: 0.085 });
    this.tone(783.99, 0.1, { type: 'square', gain: 0.032, delaySec: 0.17 });
    this.tone(1046.5, 0.16, { type: 'square', gain: 0.038, delaySec: 0.255 });
    this.tone(783.99, 0.09, { type: 'square', gain: 0.028, delaySec: 0.4 });
    this.tone(1046.5, 0.34, { type: 'square', gain: 0.04, delaySec: 0.49 });
  }

  playSubagentSpawn(): void {
    // Retro warp-in powerup chirp
    this.tone(330, 0.08, { type: 'square', gain: 0.03, glideTo: 660 });
    this.tone(660, 0.12, { type: 'triangle', gain: 0.036, delaySec: 0.06, glideTo: 990 });
  }

  playCoffeeBoost(): void {
    // Cheerful 8-bit 1-UP powerup
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this.tone(n, 0.085, { type: 'square', gain: 0.028, delaySec: i * 0.055 });
    });
  }

  playSlimeSpawn(): void {
    this.tone(180, 0.15, { type: 'triangle', gain: 0.05, glideTo: 420 });
  }

  playSlimeBonk(): void {
    this.tone(260, 0.07, { type: 'square', gain: 0.045, glideTo: 90 });
    this.tone(1046.5, 0.12, { type: 'square', gain: 0.03, delaySec: 0.06 });
    this.tone(1567.98, 0.18, { type: 'square', gain: 0.03, delaySec: 0.12 });
  }

  playCatPurr(): void {
    this.tone(587.33, 0.09, { type: 'triangle', gain: 0.045, glideTo: 880 });
    this.tone(880, 0.12, { type: 'sine', gain: 0.04, delaySec: 0.08, glideTo: 740 });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
