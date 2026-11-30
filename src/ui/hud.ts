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
}

export function queryHudElements(): HudElements {
  const byId = (id: string): HTMLElement => document.getElementById(id)!;
  return {
    elWood: byId('val-wood'),
    elCarry: byId('val-carry'),
    elScrapPill: byId('pill-scrap'),
    elScrap: byId('val-scrap'),
    elIcePill: byId('pill-ice'),
    elIce: byId('val-ice'),
    elCash: byId('val-cash'),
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
  };
}

export function syncHud(hud: HudElements, state: Readonly<GameState>): void {
  const totalWood = getTotalItemCount(state.inventory, state.player.carriedStack, 'wood');
  const totalScrap = getTotalItemCount(state.inventory, state.player.carriedStack, 'scrap');
  const totalIce = getTotalItemCount(state.inventory, state.player.carriedStack, 'ice');

  hud.elWood.textContent = String(totalWood);
  hud.elCarry.textContent = `(${state.player.carriedStack.length}/${getPlayerMaxCarry(state)})`;

  hud.elScrap.textContent = String(totalScrap);
  hud.elScrapPill.classList.toggle('hidden', totalScrap === 0 && state.hqLevel < 2);

  hud.elIce.textContent = String(totalIce);
  hud.elIcePill.classList.toggle('hidden', totalIce === 0 && state.hqLevel < 3);

  hud.elCash.textContent = String(state.inventory.cash);

  const hqDef = getStage1HqDef(state.hqLevel);
  hud.elRank.textContent = `Era ${hqDef.level} ${hqDef.bossRankName}`;

  const tier = getPlayerToolTier(state);
  const toolDef = TOOLS[tier];
  hud.elTool.textContent = `${toolDef.icon} ${toolDef.shortName}`;

  const domPath = state.empire.dominantPath;
  hud.elEmpire.textContent = getEmpireDisplayTitle(state.empire);
  if (domPath) {
    hud.elEmpire.style.borderColor = DOCTRINES[domPath].themeColor;
  }

  const dn = getDayNightVisual(state.dayNight);
  hud.elDayNight.textContent = `${dn.icon} ${dn.label}`;

  hud.elCrew.textContent = String(state.henchmen.length);

  // Survival HP & Warmth bars
  const hpPct = Math.max(0, Math.min(100, (state.player.hp / Math.max(1, state.player.maxHp)) * 100));
  hud.elHpBar.style.width = `${hpPct}%`;
  hud.elHpText.textContent = `${Math.ceil(state.player.hp)}/${state.player.maxHp}`;

  const wPct = Math.max(0, Math.min(100, state.player.warmth));
  hud.elWarmthBar.style.width = `${wPct}%`;
  hud.elWarmthText.textContent = `${Math.round(wPct)}%`;
  hud.elWarmthBar.classList.toggle('bar-cold-danger', wPct < 28);

  // Fever Boss Time bar
  const feverActive = state.fever.activeTimer > 0;
  hud.elFeverBar.style.width = `${Math.max(0, Math.min(100, state.fever.gauge))}%`;
  hud.elFeverWrap.classList.toggle('fever-active', feverActive);
  hud.elFeverLabel.textContent = feverActive
    ? `🔥 ボスタイム ${state.fever.activeTimer.toFixed(1)}s！`
    : state.fever.comboCount > 1
    ? `🔥 コンボ ×${state.fever.comboCount} (${Math.floor(state.fever.gauge)}%)`
    : `🔥 ボスタイム (${Math.floor(state.fever.gauge)}%)`;

  // Mission & Dynamic Alerts
  const obj = getNextObjective(state);
  hud.elMissionText.textContent = obj.label;

  const baseRaidActive = state.raiders.some((r) => r.campId === null) || state.raidBannerTimer > 0;
  hud.elRaidBanner.classList.toggle('hidden', !baseRaidActive);

  const coldWarning = state.blizzardActiveTimer > 0 || state.player.warmth < 30;
  hud.elColdBanner.classList.toggle('hidden', !coldWarning);
  if (state.player.warmth < 25) {
    hud.elColdBanner.textContent = '🥶 凍傷危険！急いで焚き火・シマの中へ戻れ！';
  } else {
    hud.elColdBanner.textContent = '❄️ 寒波襲来中！シマの外は体温とHPが急減するぞ！';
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
