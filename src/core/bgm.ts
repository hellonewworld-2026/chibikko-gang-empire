import type { GameState } from '../sim/types';
import { sound } from './audio';

export type BgmTrackId =
  | 'title'
  | 'era1'
  | 'era2'
  | 'era3'
  | 'era4'
  | 'era5'
  | 'era6'
  | 'cold_snap'
  | 'raid'
  | 'fever'
  | 'victory';

interface BgmTrackSpec {
  readonly id: BgmTrackId;
  readonly titleJa: string;
  readonly bpm: number;
  readonly leadType: OscillatorType;
  readonly bassType: OscillatorType;
  readonly padType: OscillatorType;
  readonly leadGain: number;
  readonly bassGain: number;
  readonly padGain: number;
  /** 16-step melody MIDI notes (0 = rest) */
  readonly melody: readonly number[];
  /** 16-step bass MIDI notes (0 = rest) */
  readonly bass: readonly number[];
  /** 4-bar chord root MIDI notes (played on steps 0, 4, 8, 12) */
  readonly chords: readonly (readonly number[])[];
  /** 16-step drum pattern: 0=none, 1=kick/tom, 2=hat/shaker, 3=snare/clap */
  readonly drums: readonly number[];
}

export const BGM_TRACKS: Readonly<Record<BgmTrackId, BgmTrackSpec>> = {
  title: {
    id: 'title',
    titleJa: '帝国の夜明け（タイトル）',
    bpm: 104,
    leadType: 'triangle',
    bassType: 'triangle',
    padType: 'sine',
    leadGain: 0.14,
    bassGain: 0.12,
    padGain: 0.055,
    melody: [62, 0, 66, 69, 74, 0, 73, 69, 71, 0, 69, 66, 64, 66, 69, 0],
    bass: [38, 0, 45, 0, 43, 0, 45, 0, 47, 0, 43, 0, 45, 0, 40, 45],
    chords: [
      [50, 57, 62],
      [55, 59, 62],
      [55, 59, 64],
      [52, 57, 61],
    ],
    drums: [1, 0, 2, 0, 3, 0, 2, 1, 1, 0, 2, 0, 3, 2, 1, 2],
  },
  era1: {
    id: 'era1',
    titleJa: '氷河と焚き火の部族（Era 1・原始）',
    bpm: 92,
    leadType: 'sine',
    bassType: 'triangle',
    padType: 'sine',
    leadGain: 0.13,
    bassGain: 0.11,
    padGain: 0.045,
    // Warm pentatonic wood-flute & tribal drum feel (D minor pentatonic)
    melody: [62, 0, 65, 0, 69, 67, 65, 0, 60, 0, 62, 65, 67, 0, 62, 0],
    bass: [38, 0, 0, 38, 41, 0, 0, 41, 36, 0, 0, 36, 38, 0, 45, 0],
    chords: [
      [50, 57, 62],
      [53, 57, 60],
      [48, 55, 60],
      [50, 57, 62],
    ],
    drums: [1, 0, 0, 1, 0, 2, 1, 0, 1, 0, 2, 0, 1, 1, 2, 0],
  },
  era2: {
    id: 'era2',
    titleJa: '木造アジトの開拓行進（Era 2・木造）',
    bpm: 112,
    leadType: 'triangle',
    bassType: 'triangle',
    padType: 'sine',
    leadGain: 0.13,
    bassGain: 0.11,
    padGain: 0.045,
    melody: [60, 64, 67, 0, 72, 69, 67, 0, 65, 69, 72, 69, 67, 64, 62, 0],
    bass: [48, 0, 43, 0, 48, 0, 43, 0, 41, 0, 45, 0, 43, 0, 47, 0],
    chords: [
      [48, 52, 55],
      [48, 52, 55],
      [41, 48, 53],
      [43, 47, 50],
    ],
    drums: [1, 0, 2, 0, 3, 0, 2, 0, 1, 0, 2, 1, 3, 0, 2, 2],
  },
  era3: {
    id: 'era3',
    titleJa: '蒸気とレンガの街（Era 3・蒸気）',
    bpm: 118,
    leadType: 'sawtooth',
    bassType: 'triangle',
    padType: 'triangle',
    leadGain: 0.075,
    bassGain: 0.13,
    padGain: 0.045,
    melody: [67, 0, 67, 70, 74, 0, 72, 70, 69, 70, 72, 0, 74, 0, 67, 0],
    bass: [43, 43, 50, 0, 46, 46, 53, 0, 48, 48, 55, 0, 50, 0, 43, 45],
    chords: [
      [55, 58, 62],
      [58, 62, 65],
      [53, 57, 60],
      [50, 54, 57],
    ],
    drums: [1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3, 2, 1, 1, 3, 2],
  },
  era4: {
    id: 'era4',
    titleJa: 'ネオン街のちびっこ親分（Era 4・現代）',
    bpm: 122,
    leadType: 'square',
    bassType: 'sawtooth',
    padType: 'triangle',
    leadGain: 0.065,
    bassGain: 0.09,
    padGain: 0.045,
    melody: [69, 0, 72, 76, 0, 74, 72, 69, 71, 0, 74, 76, 79, 0, 76, 0],
    bass: [45, 0, 45, 48, 52, 0, 48, 0, 43, 0, 43, 47, 50, 0, 47, 45],
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
      [52, 55, 59],
    ],
    drums: [1, 0, 2, 2, 3, 0, 2, 1, 1, 2, 2, 0, 3, 0, 2, 2],
  },
  era5: {
    id: 'era5',
    titleJa: 'ハイテク要塞の設計図（Era 5・ハイテク）',
    bpm: 126,
    leadType: 'triangle',
    bassType: 'sawtooth',
    padType: 'sine',
    leadGain: 0.12,
    bassGain: 0.085,
    padGain: 0.05,
    melody: [64, 68, 71, 76, 71, 68, 73, 76, 66, 69, 73, 78, 76, 73, 71, 68],
    bass: [40, 40, 52, 40, 45, 45, 57, 45, 42, 42, 54, 42, 47, 47, 59, 47],
    chords: [
      [52, 56, 59],
      [57, 61, 64],
      [54, 57, 61],
      [59, 63, 66],
    ],
    drums: [1, 2, 2, 1, 3, 2, 1, 2, 1, 2, 2, 1, 3, 2, 2, 2],
  },
  era6: {
    id: 'era6',
    titleJa: '近未来ネオ・ちびっこ帝国（Era 6・近未来）',
    bpm: 132,
    leadType: 'sawtooth',
    bassType: 'sawtooth',
    padType: 'triangle',
    leadGain: 0.08,
    bassGain: 0.095,
    padGain: 0.055,
    melody: [72, 0, 76, 79, 84, 0, 79, 76, 77, 0, 81, 84, 83, 79, 76, 0],
    bass: [48, 48, 60, 48, 45, 45, 57, 45, 41, 41, 53, 41, 43, 43, 55, 47],
    chords: [
      [60, 64, 67],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
    ],
    drums: [1, 2, 1, 2, 3, 2, 1, 2, 1, 2, 1, 2, 3, 1, 3, 2],
  },
  cold_snap: {
    id: 'cold_snap',
    titleJa: '極寒の吹雪（寒波イベント）',
    bpm: 80,
    leadType: 'sine',
    bassType: 'sine',
    padType: 'sine',
    leadGain: 0.11,
    bassGain: 0.13,
    padGain: 0.06,
    melody: [76, 0, 0, 75, 71, 0, 0, 69, 71, 0, 67, 0, 64, 0, 0, 0],
    bass: [40, 0, 0, 0, 40, 0, 43, 0, 38, 0, 0, 0, 36, 0, 39, 0],
    chords: [
      [52, 55, 59],
      [52, 55, 60],
      [50, 55, 59],
      [48, 52, 55],
    ],
    drums: [1, 0, 0, 2, 0, 0, 1, 0, 1, 0, 0, 2, 0, 2, 0, 0],
  },
  raid: {
    id: 'raid',
    titleJa: '部族襲来・縄張り防衛戦（襲撃）',
    bpm: 142,
    leadType: 'square',
    bassType: 'sawtooth',
    padType: 'triangle',
    leadGain: 0.075,
    bassGain: 0.105,
    padGain: 0.04,
    melody: [64, 64, 67, 64, 71, 0, 70, 67, 64, 64, 69, 67, 64, 62, 64, 0],
    bass: [40, 40, 40, 43, 40, 40, 45, 43, 40, 40, 40, 43, 47, 45, 43, 40],
    chords: [
      [52, 55, 59],
      [52, 55, 59],
      [50, 53, 57],
      [51, 54, 59],
    ],
    drums: [1, 2, 3, 1, 1, 2, 3, 2, 1, 2, 3, 1, 3, 1, 3, 3],
  },
  fever: {
    id: 'fever',
    titleJa: '🔥 ボスタイム無双！（フィーバー）',
    bpm: 148,
    leadType: 'square',
    bassType: 'sawtooth',
    padType: 'triangle',
    leadGain: 0.08,
    bassGain: 0.1,
    padGain: 0.05,
    melody: [72, 76, 79, 84, 79, 84, 86, 0, 81, 84, 88, 84, 79, 83, 84, 0],
    bass: [48, 60, 48, 60, 50, 62, 50, 62, 53, 65, 53, 65, 55, 67, 55, 67],
    chords: [
      [60, 64, 67],
      [62, 65, 69],
      [65, 69, 72],
      [67, 71, 74],
    ],
    drums: [1, 2, 3, 2, 1, 2, 3, 2, 1, 2, 3, 2, 1, 3, 3, 2],
  },
  victory: {
    id: 'victory',
    titleJa: '帝国完成ファンファーレ（エンディング）',
    bpm: 112,
    leadType: 'triangle',
    bassType: 'triangle',
    padType: 'sine',
    leadGain: 0.15,
    bassGain: 0.12,
    padGain: 0.06,
    melody: [72, 0, 76, 79, 84, 0, 83, 84, 86, 0, 84, 83, 84, 0, 79, 0],
    bass: [48, 0, 55, 0, 53, 0, 57, 0, 55, 0, 50, 0, 48, 52, 55, 0],
    chords: [
      [60, 64, 67],
      [65, 69, 72],
      [67, 71, 74],
      [60, 64, 67],
    ],
    drums: [1, 0, 2, 0, 3, 0, 2, 0, 1, 0, 2, 0, 3, 1, 3, 0],
  },
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Pure priority resolver determining which BGM track should play for the current game state.
 */
export function resolveBgmTrack(
  started: boolean,
  state: Readonly<GameState>,
  victoryOpen: boolean
): BgmTrackId {
  if (!started) return 'title';
  if (victoryOpen) return 'victory';
  if (state.fever.activeTimer > 0) return 'fever';
  const baseRaidActive =
    state.raiders.some((r) => r.campId === null) || state.raidBannerTimer > 0;
  if (baseRaidActive) return 'raid';
  if (state.blizzardActiveTimer > 0) return 'cold_snap';
  const clampedEra = Math.max(1, Math.min(6, Math.round(state.hqLevel)));
  return `era${clampedEra}` as BgmTrackId;
}

export class BgmEngine {
  private enabled = true;
  private volume = 0.55;
  private currentTrack: BgmTrackId = 'title';
  private stepIndex = 0;
  private timerId: number | null = null;
  private masterGain: GainNode | null = null;
  private masterCtx: AudioContext | null = null;
  private onTrackChange?: (track: BgmTrackId, titleJa: string) => void;

  public constructor() {
    sound.onUnlocked(() => {
      this.ensureRunning();
    });
  }

  public setOnTrackChange(cb: (track: BgmTrackId, titleJa: string) => void): void {
    this.onTrackChange = cb;
  }

  public getCurrentTrack(): BgmTrackId {
    return this.currentTrack;
  }

  public getTrackTitle(id: BgmTrackId = this.currentTrack): string {
    return BGM_TRACKS[id].titleJa;
  }

  public isPlaying(): boolean {
    const ctx = sound.getContext();
    return Boolean(this.timerId !== null && this.enabled && !sound.isMuted() && ctx && ctx.state === 'running');
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncMasterGain();
    if (this.enabled) {
      this.ensureRunning();
    } else {
      this.stopScheduler();
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.syncMasterGain();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setTrack(nextTrack: BgmTrackId): void {
    if (this.currentTrack === nextTrack) {
      this.ensureRunning();
      return;
    }
    this.currentTrack = nextTrack;
    this.stepIndex = 0;

    // Gentle crossfade dip on track change when already audible
    if (this.masterGain && this.masterCtx && this.masterCtx.state === 'running') {
      const now = this.masterCtx.currentTime;
      const target = this.getEffectiveGain();
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
      this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + 0.26);
    }

    this.stopScheduler();
    this.ensureRunning();
    this.onTrackChange?.(nextTrack, BGM_TRACKS[nextTrack].titleJa);
  }

  public ensureRunning(): void {
    if (!this.enabled || sound.isMuted()) {
      this.stopScheduler();
      this.syncMasterGain();
      return;
    }
    const ctx = sound.getContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (sound.getContext()?.state === 'running') {
            this.ensureRunning();
          }
        })
        .catch(() => {});
      return;
    }
    if (ctx.state !== 'running') return;

    this.bindContext(ctx);
    this.syncMasterGain();

    if (this.timerId === null) {
      const spec = BGM_TRACKS[this.currentTrack];
      const stepMs = Math.round((60_000 / spec.bpm) / 2); // 8th-note steps
      this.playStep();
      this.timerId = window.setInterval(() => {
        this.playStep();
      }, stepMs);
    }
  }

  public stop(): void {
    this.stopScheduler();
    if (this.masterGain && this.masterCtx) {
      try {
        this.masterGain.gain.setValueAtTime(0.0001, this.masterCtx.currentTime);
      } catch {
        // Ignore
      }
    }
  }

  private getEffectiveGain(): number {
    if (!this.enabled || sound.isMuted() || this.volume <= 0) return 0.0001;
    // Boosted slightly for clear playback on mobile & laptop speakers (protected by compressor)
    return Math.min(1.6, this.volume * 1.85);
  }

  private stopScheduler(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private bindContext(ctx: AudioContext): void {
    if (this.masterCtx === ctx && this.masterGain) return;
    this.masterCtx = ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.getEffectiveGain(), ctx.currentTime);

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      comp.attack.setValueAtTime(0.005, ctx.currentTime);
      comp.release.setValueAtTime(0.15, ctx.currentTime);
      this.masterGain.connect(comp);
      comp.connect(ctx.destination);
    } else {
      this.masterGain.connect(ctx.destination);
    }
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.masterCtx) return;
    const target = this.getEffectiveGain();
    const now = this.masterCtx.currentTime;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(target, now, 0.03);
    } catch {
      // Ignore
    }
  }

  private playStep(): void {
    if (!this.enabled || sound.isMuted()) return;
    const ctx = sound.getContext();
    if (!ctx || ctx.state !== 'running') return;
    this.bindContext(ctx);
    if (!this.masterGain) return;

    const spec = BGM_TRACKS[this.currentTrack];
    const step = this.stepIndex % 16;
    this.stepIndex = (this.stepIndex + 1) % 16;

    const stepSec = 60 / spec.bpm / 2;
    const now = ctx.currentTime + 0.01;

    // 1. Melody voice
    const leadNote = spec.melody[step];
    if (leadNote > 0) {
      this.scheduleVoice(ctx, midiToHz(leadNote), spec.leadType, spec.leadGain, stepSec * 0.9, now);
    }

    // 2. Bass voice
    const bassNote = spec.bass[step];
    if (bassNote > 0) {
      this.scheduleVoice(ctx, midiToHz(bassNote), spec.bassType, spec.bassGain, stepSec * 0.85, now);
    }

    // 3. Soft chord pad every 4 steps
    if (step % 4 === 0) {
      const chord = spec.chords[(step / 4) % spec.chords.length];
      for (const note of chord) {
        this.scheduleVoice(ctx, midiToHz(note), spec.padType, spec.padGain, stepSec * 3.8, now, 0.04);
      }
    }

    // 4. Percussion
    const drum = spec.drums[step];
    if (drum === 1) {
      this.scheduleKick(ctx, now);
    } else if (drum === 2) {
      this.scheduleHat(ctx, now, 0.032, 0.035);
    } else if (drum === 3) {
      this.scheduleHat(ctx, now, 0.075, 0.065, 1600);
    }
  }

  private scheduleVoice(
    ctx: AudioContext,
    freq: number,
    type: OscillatorType,
    peak: number,
    duration: number,
    now: number,
    attack = 0.012
  ): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'sawtooth' || type === 'square' ? 1900 : 3400, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(attack + 0.03, duration));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private scheduleKick(ctx: AudioContext, now: number): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private scheduleHat(
    ctx: AudioContext,
    now: number,
    duration: number,
    peak: number,
    cutoff = 5200
  ): void {
    if (!this.masterGain || typeof ctx.createBuffer !== 'function') return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = cutoff > 3000 ? 'highpass' : 'bandpass';
    filter.frequency.setValueAtTime(cutoff, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}

export const bgm = new BgmEngine();
