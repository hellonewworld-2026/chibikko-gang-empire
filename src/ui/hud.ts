import type { GameSettings } from '../core/settings';
import { DOCTRINES } from '../data/doctrines';
import { getEraBossById } from '../data/eraBosses';
import { WORLD_EVENTS } from '../data/events';
import { getFacilityEvolvedShortName } from '../data/facilityUpgrades';
import { getItemDisplayLabel, type ItemId } from '../data/items';
import { getStage1FacilityDef, getStage1HqDef } from '../data/stages/stage1_snowlot';
import { TOOLS } from '../data/tools';
import { UPGRADES } from '../data/upgrades';
import { getDayNightVisual } from '../sim/dayNight';
import { computeDoctrineModifiers, getEmpireDisplayTitle } from '../sim/empire';
import {
  checkEra2Requirements,
  ERA2_MIN_BONFIRE,
  ERA2_MIN_POP,
  ERA2_MIN_SECTORS,
  getPopulationCap,
  getRescuedPopulation,
} from '../sim/primitive';
import { getTotalItemCount } from '../sim/stack';
import {
  checkBossUpgradeEligibility,
  getEraRequirements,
  getNextObjective,
  getPlayerToolTier,
} from '../sim/state';
import { hasAffordableTech } from '../sim/tech';
import type { GameState } from '../sim/types';

export interface HudElements {
  elWoodPill: HTMLElement;
  elWood: HTMLElement;
  elCarry: HTMLElement | null;
  elStonePill: HTMLElement;
  elStone: HTMLElement;
  elMeatPill: HTMLElement;
  elMeat: HTMLElement;
  elFurPill: HTMLElement;
  elFur: HTMLElement;
  elFuelPill: HTMLElement;
  elFuel: HTMLElement;
  elPopPill: HTMLElement;
  elPop: HTMLElement;
  elScrapPill: HTMLElement;
  elScrap: HTMLElement;
  elIcePill: HTMLElement;
  elIce: HTMLElement;
  elCashPill: HTMLElement;
  elCash: HTMLElement;
  elEraMini: HTMLElement;
  elDayNightMini: HTMLElement;
  elRank: HTMLElement;
  elTool: HTMLElement;
  elEmpire: HTMLElement;
  elDayNight: HTMLElement;
  elCrew: HTMLElement;
  elSectors: HTMLElement;
  elEra2ReqRow: HTMLElement;
  elEra2Req: HTMLElement;
  elHpBar: HTMLElement;
  elHpText: HTMLElement;
  elWarmthBar: HTMLElement;
  elWarmthText: HTMLElement;
  elFeverBar: HTMLElement;
  elFeverLabel: HTMLElement;
  elFeverWrap: HTMLElement;
  elMissionPill: HTMLElement;
  elMissionText: HTMLElement;
  elBossBanner: HTMLElement;
  elBossBannerTitle: HTMLElement;
  elBossBannerSub: HTMLElement;
  elBossHpFill: HTMLElement;
  elEventBanner: HTMLElement;
  elEventBannerText: HTMLElement;
  elRelocateBanner: HTMLElement;
  elRelocateBannerText: HTMLElement;
  elRaidBanner: HTMLElement;
  elColdBanner: HTMLElement;
  elUpgradeBadge: HTMLElement;
  elTechBtn: HTMLElement;
  elCrewBtn: HTMLElement;
  elUpgradesBtn: HTMLElement;
  elDoctrineBtn: HTMLElement;
  elControlsHint: HTMLElement;
  elStatusBtn: HTMLElement;
  elStatusPopover: HTMLElement;
}

export interface HudCallbacks {
  onSelectResourceGuide?: (itemId: ItemId) => void;
  onClickEventBanner?: () => void;
  onCancelRelocate?: () => void;
}

export function queryHudElements(cb?: HudCallbacks): HudElements {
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

  const elWoodPill = byId('pill-wood');
  const elStonePill = byId('pill-stone');
  const elMeatPill = byId('pill-meat');
  const elFurPill = byId('pill-fur');

  for (const [el, itemId] of [
    [elWoodPill, 'wood'],
    [elStonePill, 'stone'],
    [elMeatPill, 'meat'],
    [elFurPill, 'fur'],
  ] as const) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      cb?.onSelectResourceGuide?.(itemId);
    });
  }

  const elEventBanner = byId('event-banner');
  elEventBanner.addEventListener('click', (e) => {
    e.stopPropagation();
    cb?.onClickEventBanner?.();
  });

  const btnCancelRelocate = byId('btn-cancel-relocate');
  btnCancelRelocate.addEventListener('click', (e) => {
    e.stopPropagation();
    cb?.onCancelRelocate?.();
  });

  return {
    elWoodPill,
    elWood: byId('val-wood'),
    elCarry: document.getElementById('val-carry'),
    elStonePill,
    elStone: byId('val-stone'),
    elMeatPill,
    elMeat: byId('val-meat'),
    elFurPill,
    elFur: byId('val-fur'),
    elFuelPill: byId('pill-fuel'),
    elFuel: byId('val-fuel'),
    elPopPill: byId('pill-pop'),
    elPop: byId('val-pop'),
    elScrapPill: byId('pill-scrap'),
    elScrap: byId('val-scrap'),
    elIcePill: byId('pill-ice'),
    elIce: byId('val-ice'),
    elCashPill: byId('pill-cash'),
    elCash: byId('val-cash'),
    elEraMini: byId('val-era-mini'),
    elDayNightMini: byId('val-daynight-mini'),
    elRank: byId('val-rank'),
    elTool: byId('val-tool'),
    elEmpire: byId('val-empire'),
    elDayNight: byId('val-daynight'),
    elCrew: byId('val-crew'),
    elSectors: byId('val-sectors'),
    elEra2ReqRow: byId('row-era2-req'),
    elEra2Req: byId('val-era2-req'),
    elHpBar: byId('bar-hp'),
    elHpText: byId('val-hp'),
    elWarmthBar: byId('bar-warmth'),
    elWarmthText: byId('val-warmth'),
    elFeverBar: byId('bar-fever'),
    elFeverLabel: byId('val-fever'),
    elFeverWrap: byId('fever-wrap'),
    elMissionPill: byId('mission-pill'),
    elMissionText: byId('mission-text'),
    elBossBanner: byId('boss-hp-banner'),
    elBossBannerTitle: byId('boss-banner-title'),
    elBossBannerSub: byId('boss-banner-sub'),
    elBossHpFill: byId('boss-hp-fill'),
    elEventBanner,
    elEventBannerText: byId('event-banner-text'),
    elRelocateBanner: byId('relocate-banner'),
    elRelocateBannerText: byId('relocate-banner-text'),
    elRaidBanner: byId('raid-banner'),
    elColdBanner: byId('cold-banner'),
    elUpgradeBadge: byId('upgrade-badge'),
    elTechBtn: byId('btn-tech'),
    elCrewBtn: byId('btn-crew'),
    elUpgradesBtn: byId('btn-upgrades'),
    elDoctrineBtn: byId('btn-doctrine'),
    elControlsHint: byId('controls-hint'),
    elStatusBtn,
    elStatusPopover,
  };
}

export function syncHud(
  hud: HudElements,
  state: Readonly<GameState>,
  settings?: Readonly<GameSettings>
): void {
  const isEra1 = state.hqLevel === 1;
  const ch = state.primitive.chapter;

  const totalWood = getTotalItemCount(state.inventory, state.player.carriedStack, 'wood');
  const totalStone = getTotalItemCount(state.inventory, state.player.carriedStack, 'stone');
  const totalMeat = getTotalItemCount(state.inventory, state.player.carriedStack, 'meat');
  const totalFur = getTotalItemCount(state.inventory, state.player.carriedStack, 'fur');
  const totalScrap = getTotalItemCount(state.inventory, state.player.carriedStack, 'scrap');
  const totalIce = getTotalItemCount(state.inventory, state.player.carriedStack, 'ice');

  hud.elWood.textContent = String(totalWood);
  // Unlimited carry: hide legacy carry cap readout cleanly
  if (hud.elCarry) {
    hud.elCarry.classList.add('hidden');
  }
  hud.elWoodPill.title = `${getItemDisplayLabel('wood', state.hqLevel).name}（上限なし・タップで入手場所を案内）`;
  hud.elStonePill.title = `${getItemDisplayLabel('stone', state.hqLevel).name}（タップで入手場所を案内）`;
  hud.elMeatPill.title = `${getItemDisplayLabel('meat', state.hqLevel).name}（タップで入手場所を案内）`;
  hud.elFurPill.title = `${getItemDisplayLabel('fur', state.hqLevel).name}（タップで入手場所を案内）`;
  hud.elScrapPill.title = getItemDisplayLabel('scrap', state.hqLevel).name;
  hud.elIcePill.title = getItemDisplayLabel('ice', state.hqLevel).name;
  hud.elCashPill.title = getItemDisplayLabel('cash', state.hqLevel).name;

  // Highlight whichever pill is actively guiding the compass
  hud.elWoodPill.classList.toggle('pill-guide-active', state.resourceGuideItemId === 'wood');
  hud.elStonePill.classList.toggle('pill-guide-active', state.resourceGuideItemId === 'stone');
  hud.elMeatPill.classList.toggle('pill-guide-active', state.resourceGuideItemId === 'meat');
  hud.elFurPill.classList.toggle('pill-guide-active', state.resourceGuideItemId === 'fur');

  const step = state.primitive.tutorialStep;

  // Progressive resource reveal: Step 0-3 Wood+Fuel only -> Step 4+ Stone -> Ch 2+ Meat/Fur -> Era 2+ Cash!
  hud.elStone.textContent = String(totalStone);
  hud.elStonePill.classList.toggle('hidden', isEra1 && step < 4 && totalStone === 0);

  hud.elMeat.textContent = String(totalMeat);
  hud.elMeatPill.classList.toggle('hidden', isEra1 && ch < 2 && totalMeat === 0);

  hud.elFur.textContent = String(totalFur);
  hud.elFurPill.classList.toggle('hidden', isEra1 && ch < 2 && totalFur === 0);

  // Bonfire fuel pill (Era 1 core mechanic!)
  hud.elFuelPill.classList.toggle('hidden', !isEra1);
  if (isEra1) {
    const fuelPct = Math.round(state.primitive.bonfireFuel);
    hud.elFuel.textContent = `${fuelPct}%`;
    hud.elFuelPill.classList.toggle('pill-danger', fuelPct < 28);
  }

  // Crew / Population cap pill (strictly 5 per Era: Era 1 max 5 -> Era 6 max 30!)
  const pop = isEra1 ? getRescuedPopulation(state.primitive) : state.henchmen.length;
  const popCap = getPopulationCap(state);
  hud.elPop.textContent = `${pop}/${popCap}`;
  hud.elPopPill.classList.toggle('hidden', isEra1 && pop === 0);

  hud.elScrap.textContent = String(totalScrap);
  hud.elScrapPill.classList.toggle('hidden', totalScrap === 0);

  hud.elIce.textContent = String(totalIce);
  hud.elIcePill.classList.toggle('hidden', totalIce === 0);

  // Cash is completely hidden throughout Era 1 (no money in primitive stone age!)
  hud.elCash.textContent = String(state.inventory.cash);
  hud.elCashPill.classList.toggle('hidden', isEra1);
  const cashIconEl = hud.elCashPill.firstElementChild;
  if (cashIconEl) {
    cashIconEl.textContent = state.hqLevel <= 3 ? '🪙' : '💵';
  }

  // Progressive button reveal: Crew Roles on 1st crew -> Research on Bonfire Lv.2 -> Boss Upgrades on Stone Workshop!
  const workshopBuilt = Boolean(state.facilities.stone_workshop?.built);
  hud.elStatusBtn.classList.toggle('hidden', isEra1 && step < 4);
  hud.elCrewBtn.classList.toggle('hidden', state.henchmen.length === 0 && isEra1);
  hud.elTechBtn.classList.toggle('hidden', isEra1 && state.primitive.bonfireLevel < 2);
  hud.elUpgradesBtn.classList.toggle('hidden', isEra1 && !workshopBuilt);

  const hqDef = getStage1HqDef(state.hqLevel);
  const dn = getDayNightVisual(state.dayNight);
  hud.elEraMini.textContent = isEra1 ? `第${ch}章 🔥Lv${state.primitive.bonfireLevel}` : `Era${hqDef.level}`;
  hud.elDayNightMini.textContent = dn.icon;

  // Detailed popover fields
  hud.elRank.textContent = isEra1 ? `原始 第${ch}章・焚き火Lv${state.primitive.bonfireLevel}` : `Era ${hqDef.level} ${hqDef.bossRankName}`;
  const tier = getPlayerToolTier(state);
  const toolDef = TOOLS[tier];
  hud.elTool.textContent = `${toolDef.icon} ${toolDef.shortName}`;

  const domPath = state.empire.dominantPath;
  hud.elEmpire.textContent = isEra1 ? '原始の焚き火部族' : getEmpireDisplayTitle(state.empire);
  if (domPath && !isEra1) {
    hud.elStatusBtn.style.borderColor = DOCTRINES[domPath].themeColor;
  }

  hud.elDayNight.textContent = `${dn.icon} ${dn.label}`;
  hud.elCrew.textContent = `${state.henchmen.length}/${popCap}人（各時代4人）`;
  const sectorTarget = isEra1 ? ERA2_MIN_SECTORS : state.grid.sectors.length;
  hud.elSectors.textContent = `${state.grid.unlockedSectorIds.length}/${sectorTarget}区画`;

  hud.elEra2ReqRow.classList.toggle('hidden', state.victoryShown);
  if (isEra1) {
    const req = checkEra2Requirements(state);
    hud.elEra2Req.textContent = `🔥${req.bonfireLevel}/${ERA2_MIN_BONFIRE} 👥${req.population}/${ERA2_MIN_POP} 🔬${req.primitiveTechs}/4 ${req.chieftainOk ? '👑済' : '⚔️未'}`;
  } else if (!state.victoryShown) {
    const req = getEraRequirements(state);
    hud.elEra2Req.textContent = `🗺️${req.unlockedSectors}/${req.requiredSectors} ⬆️${req.upgradedFacilities}/${req.requiredUpgradedFacilities} 🔬${req.eraTechsUnlocked}/${req.requiredEraTechs}`;
  }

  // Slim Survival Bars
  const hpPct = Math.max(0, Math.min(100, (state.player.hp / Math.max(1, state.player.maxHp)) * 100));
  hud.elHpBar.style.width = `${hpPct}%`;
  hud.elHpText.textContent = `${Math.ceil(state.player.hp)}/${state.player.maxHp}`;

  const wPct = Math.max(0, Math.min(100, state.player.warmth));
  hud.elWarmthBar.style.width = `${wPct}%`;
  hud.elWarmthText.textContent = `${Math.round(wPct)}%`;
  hud.elWarmthBar.classList.toggle('bar-cold-danger', wPct < 28);

  // Contextual Boss Time bar: hidden during guided tutorial Steps 0..6
  const feverActive = state.fever.activeTimer > 0;
  const showFever = !(isEra1 && step < 7) && (feverActive || state.fever.gauge >= 12 || state.fever.comboCount >= 2);
  hud.elFeverWrap.classList.toggle('hidden', !showFever);
  if (showFever) {
    hud.elFeverBar.style.width = `${Math.max(0, Math.min(100, state.fever.gauge))}%`;
    hud.elFeverWrap.classList.toggle('fever-active', feverActive);
    hud.elFeverLabel.textContent = feverActive
      ? `🔥 ボスタイム ${state.fever.activeTimer.toFixed(1)}s`
      : `🔥 ×${Math.max(1, state.fever.comboCount)} (${Math.floor(state.fever.gauge)}%)`;
  }

  // Mission & Critical Alerts (respects user off-toggle in Settings; hides mission pill during Era Boss climax)
  const obj = getNextObjective(state);
  hud.elMissionText.textContent = obj.label;
  const bossActiveOrWarning = state.eraBoss.phase === 'warning' || state.eraBoss.phase === 'active';
  hud.elMissionPill.classList.toggle(
    'hidden',
    bossActiveOrWarning || (settings ? !settings.showMissionBanner : false)
  );

  hud.elBossBanner.classList.toggle('hidden', !bossActiveOrWarning);
  if (bossActiveOrWarning) {
    const bDef = state.eraBoss.bossId ? getEraBossById(state.eraBoss.bossId) : null;
    const bossName = bDef?.nameJa ?? '時代ボス';
    if (state.eraBoss.phase === 'warning') {
      const dirs = ['東', '南東', '南', '南西', '西', '北西', '北', '北東'];
      const normAng = ((state.eraBoss.approachAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const dirLabel = dirs[Math.round(normAng / (Math.PI / 4)) % 8];
      hud.elBossBannerTitle.textContent = `🚨 ${bossName} 接近中（${dirLabel}）`;
      hud.elBossBannerSub.textContent = `あと ${Math.ceil(state.eraBoss.warningTimer)}s`;
      hud.elBossHpFill.style.width = '100%';
    } else {
      const hp = Math.max(0, state.eraBoss.hp);
      const maxHp = Math.max(1, state.eraBoss.maxHp);
      hud.elBossBannerTitle.textContent = `👑 ${bossName}`;
      hud.elBossBannerSub.textContent = `${hp}/${maxHp}`;
      hud.elBossHpFill.style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
    }
  }

  if (state.worldEvent.activeId !== null) {
    const ev = WORLD_EVENTS[state.worldEvent.activeId];
    hud.elEventBanner.classList.remove('hidden');
    hud.elEventBannerText.textContent = `${ev.bannerJa}（残り ${Math.ceil(state.worldEvent.timer)}s）`;
  } else if (state.worldEvent.prodBoostTimer > 0) {
    hud.elEventBanner.classList.remove('hidden');
    hud.elEventBannerText.textContent = `⚡ キャラバン特効：全施設生産1.8倍（残り ${Math.ceil(state.worldEvent.prodBoostTimer)}s）`;
  } else {
    hud.elEventBanner.classList.add('hidden');
  }

  if (state.relocatingFacilityId !== null) {
    const rDef = getStage1FacilityDef(state.relocatingFacilityId);
    const rFs = state.facilities[state.relocatingFacilityId];
    const rName = rDef && rFs ? getFacilityEvolvedShortName(rDef, rFs.eraTier) : state.relocatingFacilityId;
    hud.elRelocateBanner.classList.remove('hidden');
    hud.elRelocateBannerText.textContent = `📦「${rName}」配置換え中：開拓済みの緑マスをタップ`;
  } else {
    hud.elRelocateBanner.classList.add('hidden');
  }

  const activeBaseRaiders = state.raiders.filter((r) => r.campId === null && !r.fleeing).length;
  const raidsAllowed = state.hqLevel >= 2 || state.primitive.chapter >= 3;
  const waveIncomingSoon =
    raidsAllowed && activeBaseRaiders === 0 && state.raidTimer > 0 && state.raidTimer <= 10;
  const damagedCount = state.stage.facilities.filter(
    (f) => state.facilities[f.id].built && state.facilities[f.id].damaged
  ).length;

  if (activeBaseRaiders > 0 || state.raidBannerTimer > 0) {
    hud.elRaidBanner.classList.remove('hidden');
    hud.elRaidBanner.textContent =
      activeBaseRaiders > 0
        ? `⚔️ 敵襲来中（残り${activeBaseRaiders}体）！施設が壊される前に撃退せよ！`
        : '⚔️ 敵襲来！施設を守り抜け！';
  } else if (waveIncomingSoon) {
    const dirs = ['東', '南東', '南', '南西', '西', '北西', '北', '北東'];
    const normAng = ((state.raidApproachAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const dirLabel = dirs[Math.round(normAng / (Math.PI / 4)) % 8];
    hud.elRaidBanner.classList.remove('hidden');
    hud.elRaidBanner.textContent = `⚠️ 敵襲来まであと ${Math.ceil(state.raidTimer)}秒（${dirLabel}方向）！防衛塔や部下で迎え撃て！`;
  } else if (damagedCount > 0) {
    hud.elRaidBanner.classList.remove('hidden');
    hud.elRaidBanner.textContent = `🔧 破損した施設が ${damagedCount}件あります（修復パッドに立って直そう）`;
  } else {
    hud.elRaidBanner.classList.add('hidden');
  }

  const coldWarning = state.blizzardActiveTimer > 0 || state.player.warmth < 28 || (isEra1 && state.primitive.bonfireFuel < 20);
  hud.elColdBanner.classList.toggle('hidden', !coldWarning);
  if (isEra1 && state.primitive.bonfireFuel < 20) {
    hud.elColdBanner.textContent = '🔥 焚き火が消えそうだ！薪をくべろ！';
  } else if (state.player.warmth < 25) {
    hud.elColdBanner.textContent = '🥶 凍傷危険！焚き火のマスへ戻れ！';
  } else {
    hud.elColdBanner.textContent = '❄️ 寒波襲来中！';
  }

  // Auto-fade controls hint after player has played for 6 seconds, or hide completely when toggled off
  const hideHint = settings ? !settings.showControlsHint : false;
  hud.elControlsHint.classList.toggle('hidden', hideHint);
  if (!hideHint && state.time > 6) {
    hud.elControlsHint.classList.add('hint-faded');
  } else {
    hud.elControlsHint.classList.remove('hint-faded');
  }

  // Systematic Upgrade or Tech affordable badge
  const doc = computeDoctrineModifiers(state.empire);
  const anyUpgradeAffordable = UPGRADES.some((u) => checkBossUpgradeEligibility(state, u.key).ok);
  const anyTechAffordable = hasAffordableTech(state, doc.techCostMult);
  hud.elUpgradeBadge.classList.toggle('hidden', !(anyUpgradeAffordable || anyTechAffordable));

  // Pending 5-Path Empire Doctrine button
  hud.elDoctrineBtn.classList.toggle('hidden', state.empire.pendingDoctrineTier === null);
}
