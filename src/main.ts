import './styles.css';
import { createSpriteAssetManager } from './core/assets';
import { sound } from './core/audio';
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
import { GameRenderer } from './render/renderer';
import {
  createInitialState,
  hydrateStateFromSave,
  serializeStateToSave,
} from './sim/state';
import type { GameState, SimCallbacks } from './sim/types';
import { updateSimulation } from './sim/world';
import { queryHudElements, syncHud } from './ui/hud';
import { ModalController } from './ui/modals';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const elTitleOverlay = document.getElementById('title-overlay')!;
const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;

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

const loadedSave = loadSaveFromStorage(v3Storage);
let state: GameState = loadedSave ? hydrateStateFromSave(loadedSave) : createInitialState();
let started = false;
let starting = false;

const essentialOpeningIds = [
  `boss_lv${state.hqLevel}`,
  `hq_era${state.hqLevel}`,
  'node_fallen_branch',
  'ally_pochi',
];
void assets.loadManifest(essentialOpeningIds);

const hud = queryHudElements({
  onSelectResourceGuide: (itemId) => {
    state.resourceGuideItemId = state.resourceGuideItemId === itemId ? null : itemId;
    syncHud(hud, state);
  },
});
const renderer = new GameRenderer();

function persistState(): void {
  writeSaveToStorage(serializeStateToSave(state), v3Storage);
}

function resetGameRun(): void {
  clearSaveFromStorage(v3Storage);
  state = createInitialState();
  modals.closeAll();
  syncHud(hud, state);
}

const modals = new ModalController({
  getState: () => state,
  onSave: persistState,
  onSyncHud: () => syncHud(hud, state),
  onResetRun: resetGameRun,
});

const simCallbacks: SimCallbacks = {
  onSfx: (id, comboStep) => sound.playById(id, comboStep),
  onSave: () => persistState(),
  onVictory: () => modals.showVictoryModal(),
  onDoctrinePrompt: (tier) => modals.openDoctrineModal(tier),
};

let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;

function resizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  canvas.width = Math.floor(viewWidth * dpr);
  canvas.height = Math.floor(viewHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

async function startGame(): Promise<void> {
  if (started || starting) return;
  starting = true;
  sound.unlock();

  const needsWait = essentialOpeningIds.some((id) => !assets.getSprite(id));
  if (needsWait) {
    const prevLabel = btnStart.textContent;
    btnStart.disabled = true;
    btnStart.textContent = '⏳ キャラ・マップ読込中...';
    await assets.waitForSprites(essentialOpeningIds, 3500);
    btnStart.disabled = false;
    btnStart.textContent = prevLabel;
  }

  started = true;
  starting = false;
  elTitleOverlay.classList.add('hidden');
  if (state.empire.pendingDoctrineTier) {
    modals.openDoctrineModal(state.empire.pendingDoctrineTier);
  }
}

btnStart.addEventListener('click', () => {
  void startGame();
});

btnMute.addEventListener('click', () => {
  const muted = sound.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

const input = new InputController({
  target: canvas,
  shouldIgnorePointer: () => !started || modals.isAnyModalOpen(),
  onPointerEngage: () => sound.unlock(),
  onKeyDown: (code) => {
    if (
      !started &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(code)
    ) {
      startGame();
    }
  },
});

let hudAccum = 0;
let saveAccum = 0;

const loop = createGameLoop({
  onFixedStep: (dt) => {
    if (started && !modals.isAnyModalOpen()) {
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
      syncHud(hud, state);
      modals.refreshIfVisible();
    }

    saveAccum += dt;
    if (started && saveAccum >= 6) {
      saveAccum = 0;
      persistState();
    }
  },
  onRender: () => {
    renderer.render(ctx, viewWidth, viewHeight, state, input.getJoystickVisual(), assets);
  },
});

syncHud(hud, state);
loop.start();
