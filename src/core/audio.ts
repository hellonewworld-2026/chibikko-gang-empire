export const SFX_IDS = [
  // 9 legacy SFX
  'chop',
  'cash',
  'payStep',
  'buildComplete',
  'rankUp',
  'bonk',
  'shoot',
  'raidAlert',
  'upgrade',
  // 7 new M1 SFX
  'digSnow',
  'breakRubble',
  'toolBlocked',
  'techComplete',
  'doctrineSelect',
  'bossTime',
  'faint',
] as const;

export type SfxId = (typeof SFX_IDS)[number];

interface WindowWithWebkitAudio {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private sfxEnabled = true;
  private sfxVolume = 0.85;
  private silentUnlocked = false;
  private readonly unlockListeners = new Set<() => void>();

  public onUnlocked(cb: () => void): () => void {
    this.unlockListeners.add(cb);
    return () => {
      this.unlockListeners.delete(cb);
    };
  }

  private notifyUnlocked(): void {
    for (const cb of this.unlockListeners) {
      try {
        cb();
      } catch {
        // Ignore listener errors
      }
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const win = window as unknown as WindowWithWebkitAudio;
      const AudioCtx = win.AudioContext || win.webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
          this.ctx.addEventListener?.('statechange', () => {
            if (this.ctx?.state === 'running') {
              this.notifyUnlocked();
            }
          });
        } catch {
          this.ctx = null;
        }
      }
    }
    if (!this.ctx) return;

    // iOS Safari / mobile WebKit silent 1-sample buffer unlock inside user gesture
    if (!this.silentUnlocked && typeof this.ctx.createBuffer === 'function' && typeof this.ctx.createBufferSource === 'function') {
      try {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
        this.silentUnlocked = true;
      } catch {
        // Ignore
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running') {
            this.notifyUnlocked();
          }
        })
        .catch(() => {});
    } else if (this.ctx.state === 'running') {
      this.notifyUnlocked();
    }
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
  }

  public playById(id: SfxId, comboStep = 0): void {
    switch (id) {
      case 'chop':
        this.playChop();
        return;
      case 'cash':
        this.playCash();
        return;
      case 'payStep':
        this.playPayStep(comboStep);
        return;
      case 'buildComplete':
        this.playBuildComplete();
        return;
      case 'rankUp':
        this.playRankUp();
        return;
      case 'bonk':
        this.playBonk();
        return;
      case 'shoot':
        this.playShoot();
        return;
      case 'raidAlert':
        this.playRaidAlert();
        return;
      case 'upgrade':
        this.playUpgrade();
        return;
      case 'digSnow':
        this.playDigSnow();
        return;
      case 'breakRubble':
        this.playBreakRubble();
        return;
      case 'toolBlocked':
        this.playToolBlocked();
        return;
      case 'techComplete':
        this.playTechComplete();
        return;
      case 'doctrineSelect':
        this.playDoctrineSelect();
        return;
      case 'bossTime':
        this.playBossTime();
        return;
      case 'faint':
        this.playFaint();
        return;
      default: {
        const exhaustive: never = id;
        return exhaustive;
      }
    }
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delay = 0
  ): void {
    if (this.muted || !this.sfxEnabled || this.sfxVolume <= 0 || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const peak = Math.max(0.0002, gainPeak * this.sfxVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    gainPeak: number,
    delay = 0
  ): void {
    if (this.muted || !this.sfxEnabled || this.sfxVolume <= 0 || !this.ctx || this.ctx.state !== 'running') return;
    if (
      typeof this.ctx.createBuffer !== 'function' ||
      typeof this.ctx.createBufferSource !== 'function' ||
      typeof this.ctx.createBiquadFilter !== 'function'
    ) {
      return;
    }

    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = this.ctx.createGain();
    const peak = Math.max(0.0002, gainPeak * this.sfxVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // --- 9 Legacy SFX ---

  public playChop(): void {
    const jitter = 0.92 + Math.random() * 0.18;
    this.playTone(170 * jitter, 72 * jitter, 0.09, 'triangle', 0.16);
    this.playTone(420 * jitter, 180 * jitter, 0.05, 'square', 0.05);
  }

  public playCash(): void {
    const jitter = 0.96 + Math.random() * 0.08;
    this.playTone(980 * jitter, 1320 * jitter, 0.08, 'sine', 0.1);
    this.playTone(1480 * jitter, 1760 * jitter, 0.1, 'triangle', 0.08, 0.035);
  }

  public playPayStep(comboStep: number): void {
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0, 880.0];
    const safeStep = Number.isFinite(comboStep) ? comboStep : 0;
    const index = Math.min(scale.length - 1, Math.max(0, Math.floor(safeStep)));
    const note = scale[index];
    this.playTone(note, note * 1.12, 0.075, 'sine', 0.11);
  }

  public playBuildComplete(): void {
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.14, 'triangle', 0.13, 0.08);
    this.playTone(783.99, 783.99, 0.16, 'triangle', 0.14, 0.16);
    this.playTone(1046.5, 1046.5, 0.3, 'triangle', 0.16, 0.24);
  }

  public playRankUp(): void {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.02, 0.28, 'triangle', 0.15, i * 0.085);
    });
  }

  public playBonk(): void {
    this.playTone(260, 95, 0.11, 'sawtooth', 0.1);
    this.playTone(520, 220, 0.07, 'square', 0.06);
  }

  public playShoot(): void {
    this.playTone(620, 280, 0.08, 'sine', 0.07);
  }

  public playRaidAlert(): void {
    this.playTone(440, 660, 0.18, 'sawtooth', 0.07, 0);
    this.playTone(440, 660, 0.18, 'sawtooth', 0.07, 0.22);
  }

  public playUpgrade(): void {
    this.playTone(587.3, 880, 0.12, 'triangle', 0.12, 0);
    this.playTone(880, 1174.7, 0.18, 'triangle', 0.12, 0.08);
  }

  // --- 7 New M1 SFX ---

  public playDigSnow(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playNoiseBurst(0.11, 'bandpass', 1800 * jitter, 0.09, 0);
    this.playTone(210 * jitter, 110 * jitter, 0.08, 'sine', 0.07, 0.01);
  }

  public playBreakRubble(): void {
    const jitter = 0.93 + Math.random() * 0.14;
    this.playNoiseBurst(0.14, 'lowpass', 950 * jitter, 0.12, 0);
    this.playTone(140 * jitter, 52 * jitter, 0.13, 'sawtooth', 0.13, 0);
    this.playTone(310 * jitter, 145 * jitter, 0.07, 'square', 0.06, 0.04);
    this.playTone(230 * jitter, 90 * jitter, 0.08, 'triangle', 0.08, 0.085);
  }

  public playToolBlocked(): void {
    this.playTone(880, 620, 0.09, 'square', 0.08, 0);
    this.playTone(1318, 960, 0.08, 'triangle', 0.07, 0.02);
  }

  public playTechComplete(): void {
    const notes = [523.25, 659.25, 987.77, 1318.51];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.04, 0.16, 'sine', 0.11, i * 0.065);
      this.playTone(n * 0.5, n * 0.5, 0.14, 'triangle', 0.06, i * 0.065);
    });
  }

  public playDoctrineSelect(): void {
    const chord = [261.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.36, 'triangle', 0.12, i * 0.055);
    });
    this.playTone(1046.5, 1046.5, 0.42, 'sine', 0.13, 0.28);
  }

  public playBossTime(): void {
    this.playTone(130.8, 65.4, 0.18, 'sawtooth', 0.12, 0);
    const notes = [392.0, 493.88, 587.33, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.05, 0.16, 'square', 0.08, i * 0.05);
      this.playTone(n, n * 1.02, 0.22, 'triangle', 0.11, i * 0.05);
    });
  }

  public playFaint(): void {
    const notes = [440, 349.23, 261.63, 174.61];
    notes.forEach((n, i) => {
      this.playTone(n, n * 0.86, 0.17, 'triangle', 0.11, i * 0.11);
    });
  }
}

export const sound = new SoundEngine();
