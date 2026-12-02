import { describe, expect, it } from 'vitest';
import { createInitialState } from '../sim/state';
import { BGM_TRACKS, type BgmTrackId, resolveBgmTrack } from './bgm';
import type { StorageLike } from './save';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_STORAGE_KEY } from './settings';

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

  it('persists toggles and clamps volumes cleanly', () => {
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
