// Procedural Web Audio synthesizer: birthday music box, expressive brass fanfare,
// plus living garden ambient soundscape (gentle meadow breeze, songbirds, wind chimes, soft harp).

const NOTE_FREQ: Record<string, number> = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  D6: 1174.66,
};

interface ScheduledNote {
  note: string;
  time: number;
  dur: number;
}

const BIRTHDAY_MELODY: ScheduledNote[] = [
  { note: 'C4', time: 0.0, dur: 0.28 },
  { note: 'C4', time: 0.32, dur: 0.25 },
  { note: 'D4', time: 0.62, dur: 0.52 },
  { note: 'C4', time: 1.22, dur: 0.52 },
  { note: 'F4', time: 1.82, dur: 0.52 },
  { note: 'E4', time: 2.42, dur: 0.95 },

  { note: 'C4', time: 3.55, dur: 0.28 },
  { note: 'C4', time: 3.87, dur: 0.25 },
  { note: 'D4', time: 4.17, dur: 0.52 },
  { note: 'C4', time: 4.77, dur: 0.52 },
  { note: 'G4', time: 5.37, dur: 0.52 },
  { note: 'F4', time: 5.97, dur: 0.95 },
];

export class BirthdayAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private windLfo: OscillatorNode | null = null;
  private ambientTimer: number | null = null;
  private ambientStep = 0;
  private ambientActive = false;
  private muted = false;

  public init(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.28;
      this.ambientGain.connect(this.masterGain);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (this.ambientActive && !this.windNode) {
          this.startWindBed();
        }
      });
    } else if (this.ambientActive && !this.windNode) {
      this.startWindBed();
    }
  }

  public startAmbient(): void {
    this.ambientActive = true;
    this.init();
    if (this.ctx && this.ctx.state === 'running' && !this.windNode) {
      this.startWindBed();
    }
    if (this.ambientTimer === null && typeof window !== 'undefined') {
      this.ambientTimer = window.setInterval(() => {
        this.tickAmbientEvents();
      }, 2600);
    }
  }

  private startWindBed(): void {
    if (!this.ctx || !this.ambientGain || this.windNode) return;

    // 4-second looping warm pink-filtered breeze buffer
    const durationSec = 4;
    const len = Math.floor(this.ctx.sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = lastOut * 2.2;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;

    const breezeGain = this.ctx.createGain();
    breezeGain.gain.value = 0.14;

    // Slow LFO gently swelling the meadow breeze
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 180;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);

    src.connect(filter);
    filter.connect(breezeGain);
    breezeGain.connect(this.ambientGain);

    src.start();
    lfo.start();
    this.windNode = src;
    this.windLfo = lfo;
  }

  private tickAmbientEvents(): void {
    if (!this.ctx || !this.ambientGain || this.ctx.state !== 'running' || this.muted) return;
    this.ambientStep++;

    if (this.ambientStep % 2 === 0) {
      this.playSongbirdChirp();
    } else {
      this.playWindChimeSparkle();
    }
  }

  private playSongbirdChirp(): void {
    if (!this.ctx || !this.ambientGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + 0.05;
    const notes = Math.random() > 0.4 ? 3 : 2;
    const baseFreq = 2200 + Math.random() * 650;

    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq + i * 180, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.96, t + 0.12);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }

  private playWindChimeSparkle(): void {
    if (!this.ctx || !this.ambientGain || this.ctx.state !== 'running') return;
    const chimes = ['C5', 'E5', 'G5', 'B5', 'D6'];
    const now = this.ctx.currentTime + 0.04;
    const count = 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < count; i++) {
      const n = chimes[Math.floor(Math.random() * chimes.length)];
      const freq = NOTE_FREQ[n] ?? 659.25;
      const t = now + i * 0.24;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.048, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);

      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(t);
      osc.stop(t + 1.2);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(freq: number, startTime: number, duration: number, mode: 'celesta' | 'brass'): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    if (mode === 'brass') {
      osc.type = 'sawtooth';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      harmonic.frequency.setValueAtTime(freq * 2, startTime);

      // Expressive subtle brass vibrato
      const vib = this.ctx.createOscillator();
      const vibGain = this.ctx.createGain();
      vib.frequency.value = 5.4;
      vibGain.gain.value = 2.6;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);
      vib.start(startTime);
      vib.stop(startTime + duration + 0.2);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(850, startTime);
      filter.frequency.exponentialRampToValueAtTime(2050, startTime + 0.08);
      filter.frequency.exponentialRampToValueAtTime(1150, startTime + duration);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.16, startTime + 0.06);
      env.gain.exponentialRampToValueAtTime(0.1, startTime + duration * 0.7);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.14);
    } else {
      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      harmonic.frequency.setValueAtTime(freq * 2, startTime);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.17, startTime + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.45);
    }

    const harmonicGain = this.ctx.createGain();
    harmonicGain.gain.value = mode === 'brass' ? 0.24 : 0.18;

    osc.connect(filter);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    harmonic.start(startTime);
    osc.stop(startTime + duration + 0.5);
    harmonic.stop(startTime + duration + 0.5);
  }

  public playBirthdayMelody(useBrass = false): void {
    this.init();
    if (!this.ctx || this.muted) return;
    const base = this.ctx.currentTime + 0.06;
    const mode = useBrass ? 'brass' : 'celesta';

    for (const item of BIRTHDAY_MELODY) {
      const freq = NOTE_FREQ[item.note];
      if (freq) {
        this.playTone(freq, base + item.time, item.dur, mode);
      }
    }
  }

  public playBalloonPop(): void {
    this.init();
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    oscGain.gain.setValueAtTime(0.32, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.35, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
  }

  public playCubitoChime(index: number): void {
    this.init();
    if (!this.ctx || this.muted) return;
    const scale = ['C5', 'D5', 'E5', 'F5', 'G5', 'A5'];
    const note = scale[index % scale.length];
    const freq = NOTE_FREQ[note] ?? 523.25;
    this.playTone(freq, this.ctx.currentTime + 0.01, 0.24, 'celesta');
  }

  public playLetterRevealChime(): void {
    this.init();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + 0.04;
    const arpeggio = ['C5', 'E5', 'G5', 'C5'];
    arpeggio.forEach((n, idx) => {
      const freq = NOTE_FREQ[n] ?? 523.25;
      this.playTone(idx === 3 ? freq * 1.5 : freq, now + idx * 0.11, 0.45, 'celesta');
    });
  }

  public dispose(): void {
    this.ambientActive = false;
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.windNode) {
      try {
        this.windNode.stop();
      } catch {}
      this.windNode = null;
    }
    if (this.windLfo) {
      try {
        this.windLfo.stop();
      } catch {}
      this.windLfo = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
