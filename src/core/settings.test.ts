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

  it('defines valid 16-step musical specs for all 11 tracks', () => {
    const ids = Object.keys(BGM_TRACKS) as BgmTrackId[];
    expect(ids).toHaveLength(11);
    for (const id of ids) {
      const spec = BGM_TRACKS[id];
      expect(spec.titleJa.length).toBeGreaterThan(2);
      expect(spec.bpm).toBeGreaterThanOrEqual(70);
      expect(spec.melody).toHaveLength(16);
      expect(spec.bass).toHaveLength(16);
      expect(spec.drums).toHaveLength(16);
      expect(spec.chords).toHaveLength(4);
    }
  });
});
