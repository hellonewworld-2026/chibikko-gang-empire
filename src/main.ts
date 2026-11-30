import './styles.css';
import { sound } from './game/audio';
import { FACILITIES, UPGRADES, getHqDef, getUpgradeCost } from './game/config';
import { renderGame } from './game/renderer';
import { spawnFloatingText, updateSimulation } from './game/simulation';
import {
  clearSavedGame,
  createInitialState,
  getNextObjective,
  getPlayerMaxCarry,
  loadGame,
  saveGame,
} from './game/state';
import type { GameState, InputState } from './game/types';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const elWood = document.getElementById('val-wood')!;
const elCarry = document.getElementById('val-carry')!;
const elCash = document.getElementById('val-cash')!;
const elRank = document.getElementById('val-rank')!;
const elCrew = document.getElementById('val-crew')!;
const elMissionText = document.getElementById('mission-text')!;
const elRaidBanner = document.getElementById('raid-banner')!;
const elColdBanner = document.getElementById('cold-banner')!;
const elUpgradeBadge = document.getElementById('upgrade-badge')!;

const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnUpgrades = document.getElementById('btn-upgrades') as HTMLButtonElement;
const btnCloseUpgrades = document.getElementById('btn-close-upgrades') as HTMLButtonElement;
const elUpgradeModal = document.getElementById('upgrade-modal')!;
const elUpgradeList = document.getElementById('upgrade-list')!;

const elTitleOverlay = document.getElementById('title-overlay')!;
const btnStart = document.getElementById('btn-start') as HTMLButtonElement;

const elVictoryModal = document.getElementById('victory-modal')!;
const elVictoryStats = document.getElementById('victory-stats')!;
const btnEndless = document.getElementById('btn-endless') as HTMLButtonElement;
const btnReplay = document.getElementById('btn-replay') as HTMLButtonElement;

let state: GameState = loadGame();
let started = false;

const input: InputState = {
  keys: new Set<string>(),
  joyActive: false,
  joyOriginX: 0,
  joyOriginY: 0,
  joyCurrX: 0,
  joyCurrY: 0,
  joyVecX: 0,
  joyVecY: 0,
  pointerId: null,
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

// Keyboard input
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  input.keys.add(e.code);
  if (!started && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.code)) {
    startGame();
  }
});

window.addEventListener('keyup', (e) => {
  input.keys.delete(e.code);
});

window.addEventListener('blur', () => {
  input.keys.clear();
  releaseJoystick();
});

// Pointer / Touch Floating Virtual Joystick
function releaseJoystick(): void {
  input.joyActive = false;
  input.joyVecX = 0;
  input.joyVecY = 0;
  input.pointerId = null;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!started) return;
  sound.unlock();
  if (input.pointerId !== null) return;
  input.pointerId = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  input.joyActive = true;
  input.joyOriginX = e.clientX;
  input.joyOriginY = e.clientY;
  input.joyCurrX = e.clientX;
  input.joyCurrY = e.clientY;
  input.joyVecX = 0;
  input.joyVecY = 0;
});

canvas.addEventListener('pointermove', (e) => {
  if (!input.joyActive || e.pointerId !== input.pointerId) return;
  input.joyCurrX = e.clientX;
  input.joyCurrY = e.clientY;
  const dx = e.clientX - input.joyOriginX;
  const dy = e.clientY - input.joyOriginY;
  const dist = Math.hypot(dx, dy);
  const maxR = 44;
  if (dist > 4) {
    const strength = Math.min(1, dist / maxR);
    input.joyVecX = (dx / dist) * strength;
    input.joyVecY = (dy / dist) * strength;
  } else {
    input.joyVecX = 0;
    input.joyVecY = 0;
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId === input.pointerId) releaseJoystick();
});

canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerId === input.pointerId) releaseJoystick();
});

// Start / Title overlay
function startGame(): void {
  started = true;
  sound.unlock();
  elTitleOverlay.classList.add('hidden');
}

btnStart.addEventListener('click', startGame);

// Audio mute toggle
btnMute.addEventListener('click', () => {
  const muted = sound.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

const elResetModal = document.getElementById('reset-modal')!;
const btnConfirmReset = document.getElementById('btn-confirm-reset') as HTMLButtonElement;
const btnCancelReset = document.getElementById('btn-cancel-reset') as HTMLButtonElement;

// Reset run
function resetGameRun(): void {
  clearSavedGame();
  state = createInitialState();
  elVictoryModal.classList.add('hidden');
  elUpgradeModal.classList.add('hidden');
  elResetModal.classList.add('hidden');
  syncHud();
  renderUpgradeList();
}

btnReset.addEventListener('click', () => {
  elResetModal.classList.remove('hidden');
});

btnConfirmReset.addEventListener('click', resetGameRun);
btnCancelReset.addEventListener('click', () => {
  elResetModal.classList.add('hidden');
});
elResetModal.addEventListener('click', (e) => {
  if (e.target === elResetModal) elResetModal.classList.add('hidden');
});

// Upgrades modal
function renderUpgradeList(): void {
  elUpgradeList.innerHTML = '';
  for (const def of UPGRADES) {
    const lvl = state.upgrades[def.key];
    const isMax = lvl >= def.maxLevel;
    const cost = getUpgradeCost(def, lvl);
    const canAfford = !isMax && state.cash >= cost;

    const row = document.createElement('div');
    row.className = 'upgrade-row';
    row.innerHTML = `
      <div class="upgrade-info">
        <div class="upgrade-icon">${def.icon}</div>
        <div>
          <div class="upgrade-name">${def.name}<span class="upgrade-lvl">Lv.${lvl}/${def.maxLevel}</span></div>
          <div class="upgrade-desc">${def.desc}</div>
        </div>
      </div>
      <button class="buy-btn" type="button" ${canAfford ? '' : 'disabled'}>
        ${isMax ? 'MAX' : `💵 ${cost}`}
      </button>
    `;

    const buyBtn = row.querySelector('.buy-btn') as HTMLButtonElement;
    buyBtn.addEventListener('click', () => {
      if (isMax || state.cash < cost) return;
      sound.unlock();
      state.cash -= cost;
      state.upgrades[def.key] += 1;
      sound.playUpgrade();
      spawnFloatingText(
        state,
        state.player.x,
        state.player.y - 54,
        `⚡ ${def.name} Lv.${state.upgrades[def.key]}！`,
        '#fde047',
        1.15
      );
      saveGame(state);
      renderUpgradeList();
      syncHud();
    });

    elUpgradeList.appendChild(row);
  }
}

btnUpgrades.addEventListener('click', () => {
  sound.unlock();
  renderUpgradeList();
  elUpgradeModal.classList.remove('hidden');
});

btnCloseUpgrades.addEventListener('click', () => {
  elUpgradeModal.classList.add('hidden');
});

elUpgradeModal.addEventListener('click', (e) => {
  if (e.target === elUpgradeModal) {
    elUpgradeModal.classList.add('hidden');
  }
});

// Victory Modal
function showVictoryModal(): void {
  const builtCount = FACILITIES.filter((f) => state.facilities[f.id].built).length;
  elVictoryStats.innerHTML = `
    <div class="stat-box">
      <div class="stat-val">💵 ${state.totalCashEarned}</div>
      <div class="stat-lbl">総獲得キャッシュ</div>
    </div>
    <div class="stat-box">
      <div class="stat-val">${builtCount} / ${FACILITIES.length}</div>
      <div class="stat-lbl">建設した施設</div>
    </div>
    <div class="stat-box">
      <div class="stat-val">👥 ${state.henchmen.length}</div>
      <div class="stat-lbl">頼れる子分たち</div>
    </div>
  `;
  elVictoryModal.classList.remove('hidden');
}

btnEndless.addEventListener('click', () => {
  state.endlessMode = true;
  saveGame(state);
  elVictoryModal.classList.add('hidden');
});

btnReplay.addEventListener('click', resetGameRun);

// Sync HUD smoothly
function syncHud(): void {
  elWood.textContent = String(state.wood);
  elCarry.textContent = `(${state.player.carriedWood}/${getPlayerMaxCarry(state)})`;
  elCash.textContent = String(state.cash);
  elRank.textContent = `Lv.${state.hqLevel} ${getHqDef(state.hqLevel).bossRankName}`;
  elCrew.textContent = String(state.henchmen.length);

  const obj = getNextObjective(state);
  elMissionText.textContent = obj.label;

  const raidActive = state.raiders.length > 0 || state.raidBannerTimer > 0;
  elRaidBanner.classList.toggle('hidden', !raidActive);

  const coldActive = state.blizzardActiveTimer > 0;
  elColdBanner.classList.toggle('hidden', !coldActive);

  // Check if any upgrade is affordable
  const anyAffordable = UPGRADES.some(
    (u) => state.upgrades[u.key] < u.maxLevel && state.cash >= getUpgradeCost(u, state.upgrades[u.key])
  );
  elUpgradeBadge.classList.toggle('hidden', !anyAffordable);
}

// Main 60 FPS loop
let lastTime = performance.now();
let hudAccum = 0;
let saveAccum = 0;

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (started) {
    updateSimulation(state, input, dt, showVictoryModal);
  } else {
    // Animate gentle background snow & campfire flicker on title screen
    state.time += dt;
    for (const s of state.snowflakes) {
      s.y += s.speedY * dt;
      s.x += (s.driftX + Math.sin(state.time + s.phase) * 15) * dt;
      if (s.y > 1500) s.y = -10;
      if (s.x < 0) s.x += 2000;
      if (s.x > 2000) s.x -= 2000;
    }
  }

  renderGame(ctx, viewWidth, viewHeight, state, input);

  hudAccum += dt;
  if (hudAccum >= 0.12) {
    hudAccum = 0;
    syncHud();
    if (!elUpgradeModal.classList.contains('hidden')) {
      renderUpgradeList();
    }
  }

  saveAccum += dt;
  if (started && saveAccum >= 6) {
    saveAccum = 0;
    saveGame(state);
  }

  requestAnimationFrame(frame);
}

syncHud();
requestAnimationFrame(frame);
