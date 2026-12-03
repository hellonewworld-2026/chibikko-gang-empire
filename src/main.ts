import './styles.css';
import { createSpriteAssetManager } from './core/assets';
import { sound } from './core/audio';
import { bgm, resolveBgmTrack } from './core/bgm';
import { isFullscreenActive, onFullscreenChange, toggleFullscreen } from './core/fullscreen';
import { InputController } from './core/input';
import { createGameLoop } from './core/loop';
import {
  clearSaveFromStorage,
  loadSaveFromStorage,
  SAVE_KEY_V2,
  SAVE_KEY_V3,
  writeSaveToStorage,
  type StorageLike,
} from './core/save';
import {
  type GameSettings,
  getResourceSpeedMultiplier,
  loadSettings,
  type ResourceSpeedPreset,
  saveSettings,
} from './core/settings';
import { getStage1FacilityDef, getStage1HqDef } from './data/stages/stage1_snowlot';
import { GameRenderer, screenToWorld } from './render/renderer';
import { spawnFloatingText } from './sim/effects';
import { worldToTile } from './sim/grid';
import { getRescuedPopulation } from './sim/primitive';
import { getTotalItemCount } from './sim/stack';
import {
  createInitialState,
  hydrateStateFromSave,
  relocateFacility,
  serializeStateToSave,
} from './sim/state';
import type { GameState, SimCallbacks } from './sim/types';
import { updateSimulation } from './sim/world';
import { CaravanModal } from './ui/caravanModal';
import { queryHudElements, syncHud } from './ui/hud';
import { FacilityInspectCard, pickBuiltFacilityAtWorld } from './ui/inspectCard';
import { ModalController } from './ui/modals';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const elTitleOverlay = document.getElementById('title-overlay')!;
const elTitleSaveStrip = document.getElementById('title-save-strip')!;
const elTitleSaveSummary = document.getElementById('title-save-summary')!;
const elTitleBgmLabel = document.getElementById('title-bgm-label')!;
const elTitleSpeedPills = document.getElementById('title-speed-pills')!;
const btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnStartLabel = document.getElementById('btn-start-label')!;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnTitleMute = document.getElementById('btn-title-mute') as HTMLButtonElement;
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;
const btnTitleFullscreen = document.getElementById('btn-title-fullscreen') as HTMLButtonElement;
const btnReturnTitle = document.getElementById('btn-return-title') as HTMLButtonElement;
const btnTitleSettings = document.getElementById('btn-title-settings') as HTMLButtonElement;
const btnTitleHelp = document.getElementById('btn-title-help') as HTMLButtonElement;
const elBgmToast = document.getElementById('bgm-toast')!;
const elBgmToastText = document.getElementById('bgm-toast-text')!;

// Preload Nano-Banana & Blender 2.5D sprite manifest in priority tiers (essential Era 1 first!)
const assets = createSpriteAssetManager();

// Use fresh V3 reboot key so players don't load stale pre-reboot Era 2 lemonade saves!
const v3Storage: StorageLike | undefined =
  typeof window !== 'undefined' && window.localStorage
    ? {
        getItem: (k) => (k === SAVE_KEY_V2 ? window.localStorage.getItem(SAVE_KEY_V3) : null),
        setItem: (k, v) => {
          if (k === SAVE_KEY_V2) window.localStorage.setItem(SAVE_KEY_V3, v);
        },
        removeItem: (k) => {
          if (k === SAVE_KEY_V2) window.localStorage.removeItem(SAVE_KEY_V3);
        },
      }
    : undefined;

let settings: GameSettings = loadSettings();
const initialLoadedSave = loadSaveFromStorage(v3Storage);
let hasSave = Boolean(initialLoadedSave);
let state: GameState = initialLoadedSave ? hydrateStateFromSave(initialLoadedSave) : createInitialState();
state.resourceSpeedMult = getResourceSpeedMultiplier(settings.resourceSpeed);
let started = false;
let starting = false;
let bgmToastTimeout: number | null = null;

function getEssentialOpeningIds(s: Readonly<GameState>): string[] {
  return [`boss_lv${s.hqLevel}`, `hq_era${s.hqLevel}`, 'node_fallen_branch', 'ally_pochi'];
}

void assets.loadManifest(getEssentialOpeningIds(state));

const hud = queryHudElements({
  onSelectResourceGuide: (itemId) => {
    state.resourceGuideItemId = state.resourceGuideItemId === itemId ? null : itemId;
    syncHud(hud, state, settings);
  },
  onClickEventBanner: () => {
    if (state.worldEvent.activeId === 'caravan' && !state.worldEvent.caravanClaimed) {
      caravanModal.open(true);
    }
  },
  onCancelRelocate: () => {
    state.relocatingFacilityId = null;
    syncHud(hud, state, settings);
  },
});
const renderer = new GameRenderer();

function syncTitleSpeedPills(): void {
  const buttons = elTitleSpeedPills.querySelectorAll<HTMLButtonElement>('[data-speed]');
  for (const btn of buttons) {
    const active = btn.dataset.speed === settings.resourceSpeed;
    btn.classList.toggle('speed-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
}

function applyAudioSettings(): void {
  sound.setSfxEnabled(settings.sfxEnabled);
  sound.setSfxVolume(settings.sfxVolume);
  bgm.setEnabled(settings.bgmEnabled);
  bgm.setVolume(settings.bgmVolume);
  state.resourceSpeedMult = getResourceSpeedMultiplier(settings.resourceSpeed);
  syncMuteButtons();
  syncTitleBgmLabel();
  syncTitleSpeedPills();
}

function updateSettings(patch: Partial<GameSettings>): void {
  settings = { ...settings, ...patch };
  saveSettings(settings);
  applyAudioSettings();
  syncHud(hud, state, settings);
  modals.syncSettingsControls();
}

function persistState(): void {
  writeSaveToStorage(serializeStateToSave(state), v3Storage);
  hasSave = true;
}

function showBgmToast(titleJa: string): void {
  if (!started || !settings.showBgmToast || !settings.bgmEnabled || sound.isMuted()) return;
  elBgmToastText.textContent = titleJa;
  elBgmToast.classList.remove('hidden');
  if (bgmToastTimeout !== null) {
    window.clearTimeout(bgmToastTimeout);
  }
  bgmToastTimeout = window.setTimeout(() => {
    elBgmToast.classList.add('hidden');
    bgmToastTimeout = null;
  }, 3200);
}

function syncTitleBgmLabel(): void {
  if (sound.isMuted() || !settings.bgmEnabled) {
    elTitleBgmLabel.textContent = `BGMオフ（${bgm.getTrackTitle()}）`;
  } else {
    elTitleBgmLabel.textContent = bgm.getTrackTitle();
  }
}

function syncMuteButtons(): void {
  const isSilent = sound.isMuted() || (!settings.bgmEnabled && !settings.sfxEnabled);
  const icon = isSilent ? '🔇' : '🔊';
  btnMute.textContent = icon;
  btnTitleMute.textContent = icon;
}

function syncFullscreenButtons(active = isFullscreenActive()): void {
  btnFullscreen.textContent = active ? '🗗' : '⛶';
  btnFullscreen.title = active ? '全画面表示を解除' : '全画面表示にする';
  btnTitleFullscreen.innerHTML = active
    ? '<span>🗗</span><span class="title-util-lbl">解除</span>'
    : '<span>⛶</span><span class="title-util-lbl">全画面</span>';
  modals.syncSettingsControls();
}

function formatSaveSummary(s: Readonly<GameState>): string {
  const isEra1 = s.hqLevel === 1;
  const hqDef = getStage1HqDef(s.hqLevel);
  const wood = getTotalItemCount(s.inventory, s.player.carriedStack, 'wood');
  const stone = getTotalItemCount(s.inventory, s.player.carriedStack, 'stone');
  const pop = getRescuedPopulation(s.primitive);
  if (isEra1) {
    return `第${s.primitive.chapter}章・焚き火 Lv.${s.primitive.bonfireLevel} ／ 仲間 ${pop}人 ／ 🪵${wood} 🪨${stone}`;
  }
  return `Era ${hqDef.level} ${hqDef.bossRankName} ／ 💵${s.inventory.cash} ／ 仲間 ${s.henchmen.length}人`;
}

function syncTitleMenu(): void {
  if (hasSave) {
    elTitleSaveSummary.textContent = formatSaveSummary(state);
    elTitleSaveStrip.classList.remove('hidden');
    btnContinue.classList.remove('hidden');
    btnStart.classList.remove('title-btn-primary');
    btnStart.classList.add('title-btn-secondary');
    btnStartLabel.textContent = 'はじめから';
  } else {
    elTitleSaveStrip.classList.add('hidden');
    btnContinue.classList.add('hidden');
    btnStart.classList.add('title-btn-primary');
    btnStart.classList.remove('title-btn-secondary');
    btnStartLabel.textContent = 'はじめから';
  }
  syncTitleBgmLabel();
  syncMuteButtons();
}

function unlockAndStartAudio(): void {
  sound.unlock();
  bgm.ensureRunning();
  syncTitleBgmLabel();
}

function resetGameRun(): void {
  clearSaveFromStorage(v3Storage);
  hasSave = false;
  state = createInitialState();
  state.resourceSpeedMult = getResourceSpeedMultiplier(settings.resourceSpeed);
  inspectCard.close();
  caravanModal.close();
  modals.closeAll();
  syncHud(hud, state, settings);
  syncTitleMenu();
  if (!started) {
    void enterGame();
  }
}

function returnToTitle(): void {
  if (started) {
    persistState();
  }
  started = false;
  starting = false;
  state.relocatingFacilityId = null;
  inspectCard.close();
  caravanModal.close();
  modals.closeAll();
  elBgmToast.classList.add('hidden');
  elTitleOverlay.classList.remove('hidden');
  syncTitleMenu();
  bgm.setTrack('title');
}

const modals = new ModalController({
  getState: () => state,
  getSettings: () => settings,
  isInGame: () => started,
  onUpdateSettings: updateSettings,
  onToggleFullscreen: () => {
    void toggleFullscreen().then(() => {
      syncFullscreenButtons();
      resizeCanvas();
    });
  },
  onReturnToTitle: returnToTitle,
  onSave: persistState,
  onSyncHud: () => syncHud(hud, state, settings),
  onResetRun: resetGameRun,
  onModalOpen: () => {
    inspectCard.close();
    caravanModal.close();
  },
});

bgm.setOnTrackChange((_track, titleJa) => {
  syncTitleBgmLabel();
  modals.refreshIfVisible();
  showBgmToast(titleJa);
});

const simCallbacks: SimCallbacks = {
  onSfx: (id, comboStep) => sound.playById(id, comboStep),
  onSave: () => persistState(),
  onVictory: () => {
    inspectCard.close();
    caravanModal.close();
    modals.showVictoryModal();
  },
  onDoctrinePrompt: (tier) => {
    inspectCard.close();
    caravanModal.close();
    modals.openDoctrineModal(tier);
  },
  onCaravanInteract: () => {
    if (!modals.isAnyModalOpen()) {
      caravanModal.open(false);
    }
  },
};

const caravanModal = new CaravanModal({
  getState: () => state,
  simCallbacks,
  onSave: persistState,
  onSyncHud: () => syncHud(hud, state, settings),
  onModalOpen: () => {
    inspectCard.close();
    modals.closeAll();
  },
});

const inspectCard = new FacilityInspectCard({
  getState: () => state,
  simCallbacks,
  onSave: persistState,
  onSyncHud: () => syncHud(hud, state, settings),
  onPlayTap: () => sound.playCash(),
  onStartRelocate: () => {
    sound.playById('upgrade');
  },
});

let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;
let currentDpr = Math.min(window.devicePixelRatio || 1, 2);

function resizeCanvas(): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || window.innerWidth));
  const h = Math.max(1, Math.round(rect.height || window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewWidth = w;
  viewHeight = h;
  currentDpr = dpr;
  const targetW = Math.max(1, Math.floor(w * dpr));
  const targetH = Math.max(1, Math.floor(h * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
window.visualViewport?.addEventListener('resize', resizeCanvas);
const recoverRenderSurface = (): void => {
  renderer.resetCaches();
  state.groundCacheDirty = true;
  resizeCanvas();
};
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    recoverRenderSurface();
  }
});
window.addEventListener('pageshow', recoverRenderSurface);
canvas.addEventListener('contextrestored', recoverRenderSurface);
onFullscreenChange((active) => {
  syncFullscreenButtons(active);
  recoverRenderSurface();
});
resizeCanvas();

async function enterGame(): Promise<void> {
  if (started || starting) return;
  starting = true;
  unlockAndStartAudio();
  state.resourceSpeedMult = getResourceSpeedMultiplier(settings.resourceSpeed);

  const essentialIds = getEssentialOpeningIds(state);
  const needsWait = essentialIds.some((id) => !assets.getSprite(id));
  if (needsWait) {
    const activeBtn = hasSave ? btnContinue : btnStart;
    const prevHtml = activeBtn.innerHTML;
    activeBtn.disabled = true;
    activeBtn.textContent = '⏳ キャラ・マップ読込中...';
    await assets.waitForSprites(essentialIds, 3500);
    activeBtn.disabled = false;
    activeBtn.innerHTML = prevHtml;
  }

  started = true;
  starting = false;
  elTitleOverlay.classList.add('hidden');
  syncHud(hud, state, settings);
  const track = resolveBgmTrack(true, state, modals.isVictoryModalOpen());
  bgm.setTrack(track);
  bgm.ensureRunning();
  showBgmToast(bgm.getTrackTitle(track));

  if (state.empire.pendingDoctrineTier) {
    modals.openDoctrineModal(state.empire.pendingDoctrineTier);
  }
}

// Title Screen Buttons
for (const btn of elTitleSpeedPills.querySelectorAll<HTMLButtonElement>('[data-speed]')) {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    unlockAndStartAudio();
    const speed = btn.dataset.speed as ResourceSpeedPreset | undefined;
    if (speed) {
      updateSettings({ resourceSpeed: speed });
      sound.playCash();
    }
  });
}

btnContinue.addEventListener('click', () => {
  void enterGame();
});

btnStart.addEventListener('click', () => {
  unlockAndStartAudio();
  if (hasSave) {
    modals.openResetModal();
  } else {
    void enterGame();
  }
});

// First interaction anywhere on page unlocks Web Audio so Title & Game BGM begin reliably on Chrome/Safari/Mobile!
for (const ev of ['pointerdown', 'touchstart', 'click', 'keydown'] as const) {
  document.addEventListener(
    ev,
    () => {
      if (!sound.getContext() || sound.getContext()?.state !== 'running' || (settings.bgmEnabled && !sound.isMuted() && !bgm.isPlaying())) {
        unlockAndStartAudio();
      }
    },
    { capture: true, passive: true }
  );
}

sound.onUnlocked(() => {
  syncTitleBgmLabel();
  modals.refreshIfVisible();
});

function handleToggleMute(): void {
  unlockAndStartAudio();
  const muted = sound.toggleMute();
  if (muted) {
    bgm.stop();
  } else {
    bgm.ensureRunning();
  }
  syncMuteButtons();
  syncTitleBgmLabel();
  modals.syncSettingsControls();
}

btnMute.addEventListener('click', handleToggleMute);
btnTitleMute.addEventListener('click', handleToggleMute);

function handleToggleFullscreen(): void {
  unlockAndStartAudio();
  void toggleFullscreen().then(() => {
    syncFullscreenButtons();
    resizeCanvas();
  });
}

btnFullscreen.addEventListener('click', handleToggleFullscreen);
btnTitleFullscreen.addEventListener('click', handleToggleFullscreen);

btnReturnTitle.addEventListener('click', () => {
  returnToTitle();
});

btnTitleSettings.addEventListener('click', () => {
  unlockAndStartAudio();
  modals.openSettingsModal();
});

btnTitleHelp.addEventListener('click', () => {
  unlockAndStartAudio();
  modals.openHelpModal();
});

const input = new InputController({
  target: canvas,
  shouldIgnorePointer: () => !started || modals.isAnyModalOpen() || caravanModal.isOpen(),
  onPointerEngage: () => unlockAndStartAudio(),
  onCanvasTap: (clientX, clientY) => {
    if (!started || modals.isAnyModalOpen() || caravanModal.isOpen()) return;
    const rect = canvas.getBoundingClientRect();
    const { x: wx, y: wy } = screenToWorld(clientX, clientY, rect, viewWidth, viewHeight, state);

    if (state.relocatingFacilityId) {
      const fid = state.relocatingFacilityId;
      const def = getStage1FacilityDef(fid);
      const t = worldToTile(state.grid.origin, wx, wy);
      const w = def?.tileW ?? 2;
      const h = def?.tileH ?? 2;
      const targetTx = t.tx - Math.floor((w - 1) / 2);
      const targetTy = t.ty - Math.floor((h - 1) / 2);
      const res = relocateFacility(state, fid, targetTx, targetTy, simCallbacks);
      if (!res.ok) {
        sound.playById('toolBlocked');
        spawnFloatingText(state, wx, wy - 20, res.reason ?? '配置不可', '#fca5a5', 1.05);
      }
      syncHud(hud, state, settings);
      return;
    }

    if (
      state.worldEvent.activeId === 'caravan' &&
      !state.worldEvent.caravanClaimed &&
      Math.hypot(wx - state.worldEvent.caravanX, wy - state.worldEvent.caravanY) <= 62
    ) {
      caravanModal.open(true);
      return;
    }

    const tappedFacilityId = pickBuiltFacilityAtWorld(state, wx, wy);
    if (tappedFacilityId) {
      if (inspectCard.getSelectedFacilityId() === tappedFacilityId) {
        inspectCard.close();
      } else {
        inspectCard.open(tappedFacilityId);
      }
    } else if (inspectCard.isOpen()) {
      inspectCard.close();
    }
  },
  onKeyDown: (code) => {
    if (code === 'Escape') {
      if (state.relocatingFacilityId) {
        state.relocatingFacilityId = null;
        syncHud(hud, state, settings);
        return;
      }
      if (caravanModal.isOpen()) {
        caravanModal.close(true);
        return;
      }
      if (modals.isAnyModalOpen()) {
        modals.closeAll();
        return;
      }
      if (inspectCard.isOpen()) {
        inspectCard.close();
        return;
      }
    }
    if (!started && !modals.isAnyModalOpen() && !caravanModal.isOpen() && (code === 'Enter' || code === 'Space')) {
      void enterGame();
    }
  },
});

let hudAccum = 0;
let saveAccum = 0;

const loop = createGameLoop({
  onFixedStep: (dt) => {
    if (started && !modals.isAnyModalOpen() && !caravanModal.isOpen()) {
      updateSimulation(state, input.getMoveVector(), dt, simCallbacks);
    } else if (!started) {
      state.time += dt;
      for (const s of state.snowflakes) {
        s.y += s.speedY * dt;
        s.x += (s.driftX + Math.sin(state.time + s.phase) * 15) * dt;
        if (s.y > state.stage.worldHeight) s.y = -10;
        if (s.x < 0) s.x += state.stage.worldWidth;
        if (s.x > state.stage.worldWidth) s.x -= state.stage.worldWidth;
      }
    }

    hudAccum += dt;
    if (hudAccum >= 0.12) {
      hudAccum = 0;
      syncHud(hud, state, settings);
      modals.refreshIfVisible();
      inspectCard.refresh();

      const desiredTrack = resolveBgmTrack(started, state, modals.isVictoryModalOpen());
      if (bgm.getCurrentTrack() !== desiredTrack) {
        bgm.setTrack(desiredTrack);
      } else if (settings.bgmEnabled && !sound.isMuted() && !bgm.isPlaying() && sound.getContext()?.state === 'running') {
        bgm.ensureRunning();
      }
    }

    saveAccum += dt;
    if (started && saveAccum >= 6) {
      saveAccum = 0;
      persistState();
    }
  },
  onRender: () => {
    const targetW = Math.max(1, Math.floor(viewWidth * currentDpr));
    const targetH = Math.max(1, Math.floor(viewHeight * currentDpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      resizeCanvas();
    }
    renderer.render(
      ctx,
      viewWidth,
      viewHeight,
      state,
      input.getJoystickVisual(),
      assets,
      settings,
      currentDpr,
      inspectCard.getSelectedFacilityId()
    );
  },
});

applyAudioSettings();
syncTitleMenu();
syncFullscreenButtons();
syncHud(hud, state, settings);
loop.start();
