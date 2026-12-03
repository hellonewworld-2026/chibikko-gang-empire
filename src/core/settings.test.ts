import { describe, expect, it } from 'vitest';
import { createInitialState } from '../sim/state';
import { updateSimulation } from '../sim/world';
import { BGM_TRACKS, type BgmTrackId, resolveBgmTrack } from './bgm';
import type { StorageLike } from './save';
import {
  DEFAULT_SETTINGS,
  getResourceSpeedMultiplier,
  loadSettings,
  saveSettings,
  SETTINGS_STORAGE_KEY,
} from './settings';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('GameSettings persistence', () => {
  it('returns default settings when storage is empty or corrupted', () => {
    const store = createMemoryStorage();
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);

    store.setItem(SETTINGS_STORAGE_KEY, '{invalid-json');
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });

  it('persists toggles, resourceSpeed, and clamps volumes cleanly', () => {
    const store = createMemoryStorage();
    saveSettings(
      {
        ...DEFAULT_SETTINGS,
        bgmEnabled: false,
        sfxEnabled: false,
        bgmVolume: 1.5,
        sfxVolume: -0.2,
        showMissionBanner: false,
        showControlsHint: false,
        showFloatingText: false,
        showParticles: false,
        screenShake: false,
        showBgmToast: false,
        resourceSpeed: 'fast',
      },
      store
    );
    const loaded = loadSettings(store);
    expect(loaded.bgmEnabled).toBe(false);
    expect(loaded.sfxEnabled).toBe(false);
    expect(loaded.bgmVolume).toBe(1);
    expect(loaded.sfxVolume).toBe(0);
    expect(loaded.showMissionBanner).toBe(false);
    expect(loaded.showControlsHint).toBe(false);
    expect(loaded.showFloatingText).toBe(false);
    expect(loaded.showParticles).toBe(false);
    expect(loaded.screenShake).toBe(false);
    expect(loaded.showBgmToast).toBe(false);
    expect(loaded.resourceSpeed).toBe('fast');
    expect(getResourceSpeedMultiplier('slow')).toBe(0.65);
    expect(getResourceSpeedMultiplier('normal')).toBe(1.0);
    expect(getResourceSpeedMultiplier('fast')).toBe(2.0);
    expect(getResourceSpeedMultiplier('turbo')).toBe(3.5);
  });

  it('accelerates node respawns and wood generator output when resourceSpeedMult > 1', () => {
    const sNormal = createInitialState();
    const sFast = createInitialState();
    sNormal.resourceSpeedMult = 1.0;
    sFast.resourceSpeedMult = 2.0;

    sNormal.nodes[0].respawnTimer = 10;
    sFast.nodes[0].respawnTimer = 10;
    sNormal.facilities.branch_camp.built = true;
    sFast.facilities.branch_camp.built = true;

    for (let i = 0; i < 120; i++) {
      updateSimulation(sNormal, { x: 0, y: 0 }, 0.05);
      updateSimulation(sFast, { x: 0, y: 0 }, 0.05);
    }

    // After 6s: normal still waiting (~4s left), fast (2x -> 12s progress) has already respawned!
    expect(sNormal.nodes[0].respawnTimer).toBeGreaterThan(3);
    expect(sFast.nodes[0].respawnTimer).toBe(0);
    // And fast branch_camp produced strictly more wood!
    expect(sFast.facilities.branch_camp.pendingWood).toBeGreaterThan(
      sNormal.facilities.branch_camp.pendingWood
    );
  });
});

describe('BGM Track Resolution & Specs', () => {
  it('prioritizes title > victory > fever > raid > cold_snap > era1..6', () => {
    const state = createInitialState();
    expect(resolveBgmTrack(false, state, false)).toBe('title');
    expect(resolveBgmTrack(true, state, true)).toBe('victory');

    state.hqLevel = 4;
    expect(resolveBgmTrack(true, state, false)).toBe('era4');

    state.blizzardActiveTimer = 8;
    expect(resolveBgmTrack(true, state, false)).toBe('cold_snap');

    state.raidBannerTimer = 4;
    expect(resolveBgmTrack(true, state, false)).toBe('raid');

    state.fever.activeTimer = 5;
    expect(resolveBgmTrack(true, state, false)).toBe('fever');

    // Back to Title always overrides events
    expect(resolveBgmTrack(false, state, false)).toBe('title');
  });

  it('defines valid 16-step musical specs for all 12 tracks (including era_boss)', () => {
    const ids = Object.keys(BGM_TRACKS) as BgmTrackId[];
    expect(ids).toHaveLength(12);
    for (const id of ids) {
      const spec = BGM_TRACKS[id];
      expect(spec.titleJa.length).toBeGreaterThan(2);
      expect(spec.bpm).toBeGreaterThanOrEqual(70);
      expect(spec.melody).toHaveLength(16);
      expect(spec.bass).toHaveLength(16);
      expect(spec.drums).toHaveLength(16);
      expect(spec.chords).toHaveLength(4);
    }

    const bossState = createInitialState();
    bossState.hqLevel = 3;
    bossState.eraBoss.phase = 'active';
    expect(resolveBgmTrack(true, bossState, false)).toBe('era_boss');
  });

  it('starts playing BGM automatically after async AudioContext.resume() resolves', async () => {
    let oscStarted = 0;
    const makeParam = () => ({
      value: 0.5,
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      cancelScheduledValues: () => {},
      setTargetAtTime: () => {},
    });
    const fakeCtx: Record<string, unknown> = {
      state: 'suspended',
      currentTime: 0,
      sampleRate: 44100,
      destination: {},
      addEventListener: () => {},
      resume: () =>
        new Promise<void>((resolve) => {
          setTimeout(() => {
            fakeCtx.state = 'running';
            resolve();
          }, 15);
        }),
      createGain: () => ({ gain: makeParam(), connect: () => {} }),
      createBiquadFilter: () => ({ type: 'lowpass', frequency: makeParam(), connect: () => {} }),
      createOscillator: () => ({
        type: 'triangle',
        frequency: makeParam(),
        connect: () => {},
        start: () => {
          oscStarted += 1;
        },
        stop: () => {},
      }),
    };

    const g = globalThis as unknown as Record<string, unknown>;
    const prevWin = g.window;
    g.window = {
      AudioContext: function FakeAudioContext() {
        return fakeCtx;
      },
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
    };

    try {
      const { sound } = await import('./audio');
      const { bgm } = await import('./bgm');
      sound.setMuted(false);
      bgm.setEnabled(true);
      sound.unlock();
      bgm.ensureRunning();
      // Synchronously still suspended — wait for async resume to resolve
      await new Promise((r) => setTimeout(r, 60));
      expect(bgm.isPlaying()).toBe(true);
      expect(oscStarted).toBeGreaterThan(0);
      bgm.stop();
    } finally {
      g.window = prevWin;
    }
  });
});
