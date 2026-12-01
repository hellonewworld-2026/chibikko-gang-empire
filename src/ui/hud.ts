import { DOCTRINES } from '../data/doctrines';
import { getStage1HqDef } from '../data/stages/stage1_snowlot';
import { TOOLS } from '../data/tools';
import { getUpgradeCost, UPGRADES } from '../data/upgrades';
import { getDayNightVisual } from '../sim/dayNight';
import { computeDoctrineModifiers, getEmpireDisplayTitle } from '../sim/empire';
import { getTotalItemCount } from '../sim/stack';
import {
  getNextObjective,
  getPlayerMaxCarry,
  getPlayerToolTier,
} from '../sim/state';
import { hasAffordableTech } from '../sim/tech';
import type { GameState } from '../sim/types';

export interface HudElements {
  elWood: HTMLElement;
  elCarry: HTMLElement;
  elScrapPill: HTMLElement;
  elScrap: HTMLElement;
  elIcePill: HTMLElement;
  elIce: HTMLElement;
  elCash: HTMLElement;
  elEraMini: HTMLElement;
  elDayNightMini: HTMLElement;
  elRank: HTMLElement;
  elTool: HTMLElement;
  elEmpire: HTMLElement;
  elDayNight: HTMLElement;
  elCrew: HTMLElement;
  elHpBar: HTMLElement;
  elHpText: HTMLElement;
  elWarmthBar: HTMLElement;
  elWarmthText: HTMLElement;
  elFeverBar: HTMLElement;
  elFeverLabel: HTMLElement;
  elFeverWrap: HTMLElement;
  elMissionText: HTMLElement;
  elRaidBanner: HTMLElement;
  elColdBanner: HTMLElement;
  elUpgradeBadge: HTMLElement;
  elDoctrineBtn: HTMLElement;
  elControlsHint: HTMLElement;
  elStatusBtn: HTMLElement;
  elStatusPopover: HTMLElement;
}

export function queryHudElements(): HudElements {
  const byId = (id: string): HTMLElement => document.getElementById(id)!;
  const elStatusBtn = byId('btn-status');
  const elStatusPopover = byId('status-popover');

  elStatusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    elStatusPopover.classList.toggle('hidden');
  });
  document.addEventListener('pointerdown', (e) => {
    if (
      !elStatusPopover.classList.contains('hidden') &&
      e.target instanceof Node &&
      !elStatusPopover.contains(e.target) &&
      !elStatusBtn.contains(e.target)
    ) {
      elStatusPopover.classList.add('hidden');
    }
  });

  return {
    elWood: byId('val-wood'),
    elCarry: byId('val-carry'),
    elScrapPill: byId('pill-scrap'),
    elScrap: byId('val-scrap'),
    elIcePill: byId('pill-ice'),
    elIce: byId('val-ice'),
    elCash: byId('val-cash'),
    elEraMini: byId('val-era-mini'),
    elDayNightMini: byId('val-daynight-mini'),
    elRank: byId('val-rank'),
    elTool: byId('val-tool'),
    elEmpire: byId('val-empire'),
    elDayNight: byId('val-daynight'),
    elCrew: byId('val-crew'),
    elHpBar: byId('bar-hp'),
    elHpText: byId('val-hp'),
    elWarmthBar: byId('bar-warmth'),
    elWarmthText: byId('val-warmth'),
    elFeverBar: byId('bar-fever'),
    elFeverLabel: byId('val-fever'),
    elFeverWrap: byId('fever-wrap'),
    elMissionText: byId('mission-text'),
    elRaidBanner: byId('raid-banner'),
    elColdBanner: byId('cold-banner'),
    elUpgradeBadge: byId('upgrade-badge'),
    elDoctrineBtn: byId('btn-doctrine'),
    elControlsHint: byId('controls-hint'),
    elStatusBtn,
    elStatusPopover,
  };
}

export function syncHud(hud: HudElements, state: Readonly<GameState>): void {
  const totalWood = getTotalItemCount(state.inventory, state.player.carriedStack, 'wood');
  const totalScrap = getTotalItemCount(state.inventory, state.player.carriedStack, 'scrap');
  const totalIce = getTotalItemCount(state.inventory, state.player.carriedStack, 'ice');

  hud.elWood.textContent = String(totalWood);
  hud.elCarry.textContent = `${state.player.carriedStack.length}/${getPlayerMaxCarry(state)}`;

  hud.elScrap.textContent = String(totalScrap);
  hud.elScrapPill.classList.toggle('hidden', totalScrap === 0);

  hud.elIce.textContent = String(totalIce);
  hud.elIcePill.classList.toggle('hidden', totalIce === 0);

  hud.elCash.textContent = String(state.inventory.cash);

  const hqDef = getStage1HqDef(state.hqLevel);
  const dn = getDayNightVisual(state.dayNight);
  hud.elEraMini.textContent = `Era${hqDef.level}`;
  hud.elDayNightMini.textContent = dn.icon;

  // Detailed popover fields
  hud.elRank.textContent = `Era ${hqDef.level} ${hqDef.bossRankName}`;
  const tier = getPlayerToolTier(state);
  const toolDef = TOOLS[tier];
  hud.elTool.textContent = `${toolDef.icon} ${toolDef.shortName}`;

  const domPath = state.empire.dominantPath;
  hud.elEmpire.textContent = getEmpireDisplayTitle(state.empire);
  if (domPath) {
    hud.elStatusBtn.style.borderColor = DOCTRINES[domPath].themeColor;
  }

  hud.elDayNight.textContent = `${dn.icon} ${dn.label}`;
  hud.elCrew.textContent = `${state.henchmen.length}人`;

  // Slim Survival Bars
  const hpPct = Math.max(0, Math.min(100, (state.player.hp / Math.max(1, state.player.maxHp)) * 100));
  hud.elHpBar.style.width = `${hpPct}%`;
  hud.elHpText.textContent = `${Math.ceil(state.player.hp)}/${state.player.maxHp}`;

  const wPct = Math.max(0, Math.min(100, state.player.warmth));
  hud.elWarmthBar.style.width = `${wPct}%`;
  hud.elWarmthText.textContent = `${Math.round(wPct)}%`;
  hud.elWarmthBar.classList.toggle('bar-cold-danger', wPct < 28);

  // Contextual Boss Time bar: show only when actively charging (>= 12%) or active
  const feverActive = state.fever.activeTimer > 0;
  const showFever = feverActive || state.fever.gauge >= 12 || state.fever.comboCount >= 2;
  hud.elFeverWrap.classList.toggle('hidden', !showFever);
  if (showFever) {
    hud.elFeverBar.style.width = `${Math.max(0, Math.min(100, state.fever.gauge))}%`;
    hud.elFeverWrap.classList.toggle('fever-active', feverActive);
    hud.elFeverLabel.textContent = feverActive
      ? `🔥 ボスタイム ${state.fever.activeTimer.toFixed(1)}s`
      : `🔥 ×${Math.max(1, state.fever.comboCount)} (${Math.floor(state.fever.gauge)}%)`;
  }

  // Mission & Critical Alerts
  const obj = getNextObjective(state);
  hud.elMissionText.textContent = obj.label;

  const baseRaidActive = state.raiders.some((r) => r.campId === null) || state.raidBannerTimer > 0;
  hud.elRaidBanner.classList.toggle('hidden', !baseRaidActive);

  const coldWarning = state.blizzardActiveTimer > 0 || state.player.warmth < 28;
  hud.elColdBanner.classList.toggle('hidden', !coldWarning);
  if (state.player.warmth < 25) {
    hud.elColdBanner.textContent = '🥶 凍傷危険！シマの中へ戻れ！';
  } else {
    hud.elColdBanner.textContent = '❄️ 寒波襲来中！';
  }

  // Auto-fade controls hint after player has played for 6 seconds
  if (state.time > 6) {
    hud.elControlsHint.classList.add('hint-faded');
  } else {
    hud.elControlsHint.classList.remove('hint-faded');
  }

  // Upgrade or Tech affordable badge
  const doc = computeDoctrineModifiers(state.empire);
  const anyUpgradeAffordable = UPGRADES.some(
    (u) =>
      state.upgrades[u.key] < u.maxLevel &&
      state.inventory.cash >= getUpgradeCost(u, state.upgrades[u.key])
  );
  const anyTechAffordable = hasAffordableTech(state, doc.techCostMult);
  hud.elUpgradeBadge.classList.toggle('hidden', !(anyUpgradeAffordable || anyTechAffordable));

  // Pending 5-Path Empire Doctrine button
  hud.elDoctrineBtn.classList.toggle('hidden', state.empire.pendingDoctrineTier === null);
}
