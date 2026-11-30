class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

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
    // Ascending pentatonic pop like hyper-casual mobile ads
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0, 880.0];
    const note = scale[Math.min(scale.length - 1, Math.max(0, comboStep))];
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
}

export const sound = new SoundEngine();
