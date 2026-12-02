import type { StorageLike } from './save';

export const SETTINGS_STORAGE_KEY = 'chibikko_gang_empire_settings_v1';

export type ResourceSpeedPreset = 'slow' | 'normal' | 'fast' | 'turbo';

export interface ResourceSpeedOption {
  readonly id: ResourceSpeedPreset;
  readonly icon: string;
  readonly label: string;
  readonly mult: number;
  readonly desc: string;
}

export const RESOURCE_SPEED_OPTIONS: readonly ResourceSpeedOption[] = [
  { id: 'slow', icon: '🐢', label: 'じっくり', mult: 0.65, desc: '歯ごたえ重視（0.65×）' },
  { id: 'normal', icon: '⚖️', label: 'ふつう', mult: 1.0, desc: '標準バランス（1.0×）' },
  { id: 'fast', icon: '⚡', label: 'サクサク', mult: 2.0, desc: '資源2倍速で快適（2.0×）' },
  { id: 'turbo', icon: '🚀', label: '爆速', mult: 3.5, desc: '資源3.5倍速の超爽快（3.5×）' },
];

export function getResourceSpeedMultiplier(preset: ResourceSpeedPreset): number {
  const found = RESOURCE_SPEED_OPTIONS.find((o) => o.id === preset);
  return found ? found.mult : 1.0;
}

function asResourceSpeed(v: unknown, fallback: ResourceSpeedPreset): ResourceSpeedPreset {
  if (v === 'slow' || v === 'normal' || v === 'fast' || v === 'turbo') return v;
  return fallback;
}

export interface GameSettings {
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  bgmVolume: number;
  sfxVolume: number;
  showMissionBanner: boolean;
  showControlsHint: boolean;
  showFloatingText: boolean;
  showParticles: boolean;
  screenShake: boolean;
  showBgmToast: boolean;
  resourceSpeed: ResourceSpeedPreset;
}

export const DEFAULT_SETTINGS: Readonly<GameSettings> = Object.freeze({
  bgmEnabled: true,
  sfxEnabled: true,
  bgmVolume: 0.55,
  sfxVolume: 0.85,
  showMissionBanner: true,
  showControlsHint: true,
  showFloatingText: true,
  showParticles: true,
  screenShake: true,
  showBgmToast: true,
  resourceSpeed: 'normal',
});

function getDefaultStorage(): StorageLike | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function clamp01(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function loadSettings(storage?: StorageLike | null): GameSettings {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return { ...DEFAULT_SETTINGS };
  try {
    const raw = store.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      bgmEnabled: asBool(parsed.bgmEnabled, DEFAULT_SETTINGS.bgmEnabled),
      sfxEnabled: asBool(parsed.sfxEnabled, DEFAULT_SETTINGS.sfxEnabled),
      bgmVolume: clamp01(parsed.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      showMissionBanner: asBool(parsed.showMissionBanner, DEFAULT_SETTINGS.showMissionBanner),
      showControlsHint: asBool(parsed.showControlsHint, DEFAULT_SETTINGS.showControlsHint),
      showFloatingText: asBool(parsed.showFloatingText, DEFAULT_SETTINGS.showFloatingText),
      showParticles: asBool(parsed.showParticles, DEFAULT_SETTINGS.showParticles),
      screenShake: asBool(parsed.screenShake, DEFAULT_SETTINGS.screenShake),
      showBgmToast: asBool(parsed.showBgmToast, DEFAULT_SETTINGS.showBgmToast),
      resourceSpeed: asResourceSpeed(parsed.resourceSpeed, DEFAULT_SETTINGS.resourceSpeed),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Readonly<GameSettings>, storage?: StorageLike | null): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}
