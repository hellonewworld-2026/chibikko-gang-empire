/**
 * Full 6-Era Multi-Doctrine Headless Balance Verification Bot (`npm run sim:balance`).
 *
 * Verifies the 30-minute-per-Era (~180 min total) standard Normal (1.0x) target across:
 *   Era 1: 原始時代 (Primitive)
 *   Era 2: 古代時代 (Ancient)
 *   Era 3: 中世時代 (Medieval)
 *   Era 4: 近代時代 (Early Modern)
 *   Era 5: 現代時代 (Modern)
 *   Era 6: 近未来時代 (Near-Future -> Crown Monument Victory)
 *
 * Evaluates 3 player profiles (balanced/neutral, commerce, industry) using actual
 * game data tables from src/data/* and src/sim/*.
 */
import type { EmpirePath } from '../src/data/doctrines';
import {
  getFacilityEraUpgradeCost,
  getFacilityTierStats,
} from '../src/data/facilityUpgrades';
import type { ItemCostMap, ItemId } from '../src/data/items';
import {
  HQ_X,
  HQ_Y,
  STAGE1_FACILITIES,
  STAGE1_HQ_ERAS,
  STAGE1_NODE_PROFILES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../src/data/stages/stage1_snowlot';
import type { EraLevel, FacilityId } from '../src/data/stages/types';
import { PRIMITIVE_TECH_IDS, TECH_TREE, type TechId } from '../src/data/techTree';
import {
  getBaseFortressAutoSpeedMult,
  getBaseHarvestYieldMultiplier,
  getBaseIncomeMultiplier,
  getSystematicUpgradeTier,
  type UpgradeKey,
} from '../src/data/upgrades';
import { chooseDoctrinePerk, computeDoctrineModifiers } from '../src/sim/empire';
import {
  createInitialGridState,
  getEffectiveSectorCost,
  isSectorUnlockable,
} from '../src/sim/grid';
import {
  BONFIRE_UPGRADE_COSTS,
  CREW_PER_ERA,
  ERA2_MIN_BONFIRE,
  ERA2_MIN_POP,
  ERA2_MIN_SECTORS,
  FUEL_PER_WOOD,
  getBonfireFuelBurnPerSec,
  type BonfireLevel,
  type TutorialStep,
} from '../src/sim/primitive';
import {
  computeCrewRecruitCost,
  ERA_PROGRESSION_MILESTONES,
} from '../src/sim/state';
import { computeTechBonuses, getEffectiveTechCost } from '../src/sim/tech';
import type { EmpireState } from '../src/sim/types';

type Inv = Record<ItemId, number>;

interface DoctrineProfile {
  readonly name: string;
  readonly picks: readonly [EmpirePath, EmpirePath, EmpirePath];
}

const PROFILES: readonly DoctrineProfile[] = [
  { name: 'Balanced (Standard)', picks: ['science', 'commerce', 'culture'] },
  { name: 'Commerce Focus', picks: ['commerce', 'commerce', 'commerce'] },
  { name: 'Industry Focus', picks: ['industry', 'industry', 'industry'] },
];

interface EraRunResult {
  readonly profile: string;
  readonly step0FireMin: number;
  readonly tutorialDoneMin: number;
  readonly worker1Min: number;
  readonly worker2Min: number;
  readonly eraDurationsMin: Record<EraLevel, number>;
  readonly eraEndTimesMin: Record<EraLevel, number>;
  readonly totalMin: number;
  readonly builtCount: number;
  readonly upgradedToMaxCount: number;
  readonly sectorsUnlocked: number;
  readonly crewCount: number;
  readonly techCount: number;
  readonly upgrades: Record<UpgradeKey, number>;
}

function canPay(inv: Inv, cost: Readonly<ItemCostMap>): boolean {
  for (const [k, v] of Object.entries(cost)) {
    if (typeof v !== 'number' || v <= 0) continue;
    const have = inv[k as ItemId] ?? 0;
    if (!Number.isFinite(have) || have < v) return false;
  }
  return true;
}

function pay(inv: Inv, cost: Readonly<ItemCostMap>): void {
  for (const [k, v] of Object.entries(cost)) {
    if (typeof v !== 'number' || v <= 0) continue;
    inv[k as ItemId] -= v;
  }
}

function runProfileSim(profile: DoctrineProfile): EraRunResult {
  const grid = createInitialGridState(WORLD_WIDTH, WORLD_HEIGHT, HQ_X, HQ_Y);
  const inv: Inv = { wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 0 };
  const built = new Set<FacilityId>();
  const facilityTier = new Map<FacilityId, EraLevel>();
  const techs: TechId[] = [];
  const techSet = new Set<TechId>();
  const upgrades: Record<UpgradeKey, number> = { speed: 0, carry: 0, power: 0, income: 0 };
  const empire: EmpireState = {
    scores: { commerce: 0, combat: 0, industry: 0, science: 0, culture: 0 },
    chosenPerks: [],
    dominantPath: null,
    pendingDoctrineTier: null,
  };

  let t = 0;
  const dt = 1;
  let era: EraLevel = 1;
  let step: TutorialStep = 0;
  let chapter = 0;
  let bonfireLevel: BonfireLevel = 1;
  let fuel = 28;
  let stoked = 0;
  let rescued = 0;
  let recruitedCrewCount = 0;
  let raidsRepelled = 0;
  let chieftainDefeated = false;

  const milestones: Record<string, number> = {};
  const eraStartSec: Record<EraLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const eraEndSec: Record<EraLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  const facById = new Map(STAGE1_FACILITIES.map((f) => [f.id, f]));
  const techById = new Map(TECH_TREE.map((td) => [td.id, td]));

  // Node per-second reference yields from actual stage1_snowlot profiles
  const branchWoodPerSec =
    (STAGE1_NODE_PROFILES.fallen_branch.yields.wood ?? 4) /
    STAGE1_NODE_PROFILES.fallen_branch.respawnSec;
  const timberWoodPerSec =
    (STAGE1_NODE_PROFILES.timber.yields.wood ?? 6) /
    STAGE1_NODE_PROFILES.timber.respawnSec;
  const stonePerSec =
    (STAGE1_NODE_PROFILES.stone_outcrop.yields.stone ?? 3) /
    STAGE1_NODE_PROFILES.stone_outcrop.respawnSec;
  const beastMeatPerSec =
    (STAGE1_NODE_PROFILES.beast_den.yields.meat ?? 3) /
    STAGE1_NODE_PROFILES.beast_den.respawnSec;
  const beastFurPerSec =
    (STAGE1_NODE_PROFILES.beast_den.yields.fur ?? 2) /
    STAGE1_NODE_PROFILES.beast_den.respawnSec;
  const timberScrapPerSec =
    (STAGE1_NODE_PROFILES.timber.yields.scrap ?? 1) /
    STAGE1_NODE_PROFILES.timber.respawnSec;
  const ironScrapPerSec =
    (STAGE1_NODE_PROFILES.iron_container.yields.scrap ?? 6) /
    STAGE1_NODE_PROFILES.iron_container.respawnSec;
  const ironIcePerSec =
    (STAGE1_NODE_PROFILES.iron_container.yields.ice ?? 3) /
    STAGE1_NODE_PROFILES.iron_container.respawnSec;
  const goldScrapPerSec =
    (STAGE1_NODE_PROFILES.gold_container.yields.scrap ?? 8) /
    STAGE1_NODE_PROFILES.gold_container.respawnSec;
  const goldIcePerSec =
    (STAGE1_NODE_PROFILES.gold_container.yields.ice ?? 6) /
    STAGE1_NODE_PROFILES.gold_container.respawnSec;

  const era1BuildOrder: readonly FacilityId[] = [
    'straw_tent_1',
    'branch_camp',
    'stone_quarry',
    'stone_workshop',
    'straw_tent_2',
    'hunter_lodge',
    'cooking_hearth',
    'tannery',
    'watch_tower',
    'ancestral_totem',
  ];

  // Operator assignment priority (top revenue/yield facilities get staff first)
  const operatorPriority: readonly FacilityId[] = [
    'neo_stock_exchange',
    'cyber_data_center',
    'gold_vault',
    'neon_arcade_plaza',
    'arcade_corner',
    'pizza_stand',
    'lemonade_stand',
    'quantum_fabricator',
    'cryo_refinery',
    'cryo_extractor',
    'scrap_recycler',
    'scrap_smithy',
    'soda_factory',
    'stone_quarry',
    'wood_shed',
    'hunter_lodge',
    'branch_camp',
  ];

  // Max ~6 hours simulated cap
  let victory = false;
  while (t < 21600 && !victory) {
    t += dt;
    const techBonuses = computeTechBonuses(techs);
    const doc = computeDoctrineModifiers(empire);
    const yieldMult = getBaseHarvestYieldMultiplier(upgrades.carry) * techBonuses.harvestYieldMult;

    // Housing aura from evolved Straw Tents
    let housingAura = 0;
    for (const hid of ['straw_tent_1', 'straw_tent_2'] as const) {
      if (built.has(hid)) {
        const hDef = facById.get(hid)!;
        const hTier = facilityTier.get(hid) ?? 1;
        housingAura += getFacilityTierStats(hDef, hTier, false).housingCrewAuraBonus;
      }
    }

    // Hearth aura
    let hearthMult = 1.0;
    if (built.has('cooking_hearth')) {
      const hDef = facById.get('cooking_hearth')!;
      const hTier = facilityTier.get('cooking_hearth') ?? 1;
      hearthMult = 1 + getFacilityTierStats(hDef, hTier, false).hearthAutoSpeedBonus;
    }

    const hasOrbital = built.has('orbital_beacon');
    const autoSpeedMult =
      getBaseFortressAutoSpeedMult(upgrades.carry) *
      techBonuses.autoGeneratorSpeedMult *
      (1 + housingAura) *
      (hasOrbital ? 1.25 : 1.0);

    // Extra global income bonus from evolved Gold Vault & Neo Stock Exchange
    const hasGoldVault = built.has('gold_vault');
    const hasNeoExchange = built.has('neo_stock_exchange');
    let extraGlobalIncomeBonus = 0;
    if (hasGoldVault) {
      const tGv = facilityTier.get('gold_vault') ?? 4;
      extraGlobalIncomeBonus += Math.max(0, tGv - 4) * 0.04;
    }
    if (hasNeoExchange) {
      const tNe = facilityTier.get('neo_stock_exchange') ?? 6;
      extraGlobalIncomeBonus += Math.max(0, tNe - 6) * 0.04;
    }

    const feverIncomeAvg = era >= 6 ? 1.15 : 1.08;
    const incomeMult =
      (getBaseIncomeMultiplier(upgrades.income, hasGoldVault, hasNeoExchange) + extraGlobalIncomeBonus) *
      doc.shopIncomeMult *
      techBonuses.shopIncomeMult *
      techBonuses.globalAllBonusMult *
      feverIncomeAvg;

    if (era === 1) {
      // ================= ERA 1: 原始時代 =================
      const isBlizzard = step < 4 || t % 300 > 240;
      const hasFireCraft = techSet.has('fire_craft');
      const fakePrim = {
        chapter: chapter as 0 | 1 | 2 | 3 | 4,
        tutorialStep: step,
        bonfireLevel,
        bonfireFuel: fuel,
        bonfirePaid: {},
        openingWoodStoked: stoked,
        raidsRepelled,
        coldSnapSurvived: false,
        chieftainDefeated,
        survivors: Array.from({ length: CREW_PER_ERA }, (_, idx) => ({
          id: `s${idx}`,
          name: 'w',
          allyId: 'ally_pochi' as const,
          capColor: '#fff',
          x: 0,
          y: 0,
          requiredSectorId: null,
          minTutorialStep: 1 as TutorialStep,
          thawProgress: idx < rescued ? 1 : 0,
          rescued: idx < rescued,
        })),
      };
      const burn = getBonfireFuelBurnPerSec(fakePrim, isBlizzard, hasFireCraft);
      fuel = Math.max(0, fuel - burn * dt);

      if ((fuel < 65 || stoked < 3) && inv.wood >= 1) {
        inv.wood -= 1;
        fuel = Math.min(100, fuel + FUEL_PER_WOOD);
        stoked += 1;
      }

      const hasEast = grid.unlockedSectorIds.includes('sec_r1_e');
      const activeNodesWood = step < 4 ? 4.5 : Math.min(6, 4 + grid.unlockedSectorIds.length * 0.3);
      const activeNodesStone = hasEast ? Math.min(4, 1.2 + grid.unlockedSectorIds.length * 0.4) : 0;
      const activeNodesBeast =
        step >= 7 && grid.unlockedSectorIds.length >= 2
          ? Math.min(3, 1 + Math.max(0, grid.unlockedSectorIds.length - 2) * 0.4)
          : 0;

      const coldUptime =
        step < 4
          ? 0.92
          : 0.62 + (built.has('tannery') ? 0.12 : 0) + (techSet.has('fur_clothing') ? 0.10 : 0);
      // 4 rescued Era 1 crew (gather specialist role bonuses +35% speed, +25% yield)
      const workerFactor = 1 + rescued * 0.10 * hearthMult * Math.min(1.5, autoSpeedMult);
      const toolMult =
        techBonuses.harvestSpeedMult * (1 + upgrades.power * 0.08) * Math.min(1.45, yieldMult * 0.72 + 0.28);
      const gatherScale = (step < 4 ? 0.80 : 0.62) * toolMult * coldUptime * Math.min(1.65, workerFactor);

      inv.wood += activeNodesWood * branchWoodPerSec * gatherScale * dt;
      inv.stone += activeNodesStone * stonePerSec * gatherScale * dt;
      inv.meat += activeNodesBeast * beastMeatPerSec * gatherScale * dt;
      inv.fur += activeNodesBeast * beastFurPerSec * gatherScale * dt;

      // Automated Era 1 generators
      for (const id of ['branch_camp', 'stone_quarry', 'hunter_lodge'] as const) {
        if (!built.has(id)) continue;
        const f = facById.get(id)!;
        const rate = (hearthMult * autoSpeedMult * 0.78) / (f.cycleTime ?? 8);
        if (f.woodPerCycle) inv.wood += f.woodPerCycle * doc.generatorYieldMult * rate * dt;
        if (f.stonePerCycle) inv.stone += f.stonePerCycle * doc.generatorYieldMult * rate * dt;
        if (f.meatPerCycle) inv.meat += f.meatPerCycle * doc.generatorYieldMult * rate * dt;
        if (f.furPerCycle) inv.fur += f.furPerCycle * doc.generatorYieldMult * rate * dt;
      }

      // Housing-cap & sector-gated survivor rescue (strictly 4 max in Era 1!)
      const popCap = Math.min(
        CREW_PER_ERA,
        1 +
          (built.has('straw_tent_1') ? 2 : 0) +
          (built.has('straw_tent_2') ? 1 : 0)
      );
      const visibleTotal = (step >= 1 ? 1 : 0) + grid.unlockedSectorIds.length;
      if (rescued < Math.min(CREW_PER_ERA, popCap, visibleTotal)) {
        rescued += 1;
        milestones[`worker_${rescued}`] = t;
      }

      // Era 1 facilities
      for (const id of era1BuildOrder) {
        if (built.has(id)) continue;
        const def = facById.get(id)!;
        if ((def.minTutorialStep ?? 0) > step || (def.minChapter ?? 0) > chapter) continue;
        if (canPay(inv, def.cost)) {
          pay(inv, def.cost);
          built.add(id);
          facilityTier.set(id, def.unlockHqLevel);
          break;
        }
      }

      // Sector expansion
      if (step === 4 && !hasEast) {
        const east = grid.sectors[0];
        const secCost = getEffectiveSectorCost(grid, east);
        if (canPay(inv, secCost)) {
          pay(inv, secCost);
          grid.unlockedSectorIds.push(east.id);
        }
      } else if (step >= 7 && grid.unlockedSectorIds.length < ERA2_MIN_SECTORS) {
        const nextSec = grid.sectors[grid.unlockedSectorIds.length];
        const secCost = getEffectiveSectorCost(grid, nextSec);
        if (canPay(inv, secCost) && inv.wood > (secCost.wood ?? 0) + 12) {
          pay(inv, secCost);
          grid.unlockedSectorIds.push(nextSec.id);
        }
      }

      // Era 1 Boss Upgrades (power/carry/speed up to Lv.2)
      if (built.has('stone_workshop') && bonfireLevel >= 2) {
        for (const k of ['power', 'carry', 'speed'] as const) {
          if (upgrades[k] >= 2) continue;
          const tier = getSystematicUpgradeTier(k, upgrades[k]);
          if (tier.minBonfireLevel && bonfireLevel < tier.minBonfireLevel) continue;
          if (tier.requiredTech && !techSet.has(tier.requiredTech)) continue;
          if (tier.requiredFacility && !built.has(tier.requiredFacility)) continue;
          if (canPay(inv, tier.cost)) {
            pay(inv, tier.cost);
            upgrades[k] += 1;
            break;
          }
        }
      }

      // Era 1 Techs
      if (bonfireLevel >= 2) {
        for (const tid of PRIMITIVE_TECH_IDS) {
          if (techSet.has(tid)) continue;
          const td = techById.get(tid)!;
          if (!td.prerequisiteTechIds.every((p) => techSet.has(p))) continue;
          if (canPay(inv, td.cost)) {
            pay(inv, td.cost);
            techs.push(tid);
            techSet.add(tid);
            break;
          }
        }
      }

      // Bonfire Lv 1 -> 5
      if (step >= 6 && bonfireLevel < 5) {
        const bCost = BONFIRE_UPGRADE_COSTS[bonfireLevel];
        if (canPay(inv, bCost)) {
          pay(inv, bCost);
          bonfireLevel = (bonfireLevel + 1) as BonfireLevel;
          milestones[`bonfire_lv${bonfireLevel}`] = t;
        }
      }

      // Guided steps
      if (step === 0 && stoked >= 3) { step = 1; milestones.step0_fire = t; }
      if (step === 1 && rescued >= 1) { step = 2; milestones.step1_worker1 = t; }
      if (step === 2 && built.has('straw_tent_1')) { step = 3; }
      if (step === 3 && built.has('branch_camp')) { step = 4; }
      if (step === 4 && grid.unlockedSectorIds.includes('sec_r1_e')) { step = 5; milestones.step4_east = t; }
      if (step === 5 && built.has('stone_quarry')) { step = 6; }
      if (step === 6 && bonfireLevel >= 2) { step = 7; milestones.tutorial_done = t; }

      // Raids & Chieftain
      if (chapter >= 3 && raidsRepelled < 3 && t % 240 === 0) raidsRepelled += 1;
      if (
        chapter >= 4 &&
        !chieftainDefeated &&
        bonfireLevel >= ERA2_MIN_BONFIRE &&
        techs.length >= PRIMITIVE_TECH_IDS.length &&
        grid.unlockedSectorIds.length >= ERA2_MIN_SECTORS &&
        rescued >= ERA2_MIN_POP
      ) {
        t += 150;
        chieftainDefeated = true;
      }

      // Chapter transitions
      if (chapter === 0 && step >= 4) { chapter = 1; milestones.ch0 = t; }
      if (chapter === 1 && step >= 7 && bonfireLevel >= 2 && grid.unlockedSectorIds.length >= 3 && built.has('stone_workshop')) {
        chapter = 2; milestones.ch1 = t;
      }
      if (chapter === 2 && rescued >= 3 && bonfireLevel >= 3 && techSet.has('stone_tools') && built.has('hunter_lodge')) {
        chapter = 3; milestones.ch2 = t;
      }
      if (chapter === 3 && bonfireLevel >= 4 && built.has('tannery') && built.has('watch_tower') && raidsRepelled >= 3) {
        chapter = 4; milestones.ch3 = t;
      }

      // Era 1 -> Era 2 HQ Pad
      const era1Ready =
        bonfireLevel >= ERA2_MIN_BONFIRE &&
        rescued >= ERA2_MIN_POP &&
        grid.unlockedSectorIds.length >= ERA2_MIN_SECTORS &&
        PRIMITIVE_TECH_IDS.every((id) => techSet.has(id)) &&
        chieftainDefeated;

      if (era1Ready && canPay(inv, STAGE1_HQ_ERAS[0].upgradeCost)) {
        pay(inv, STAGE1_HQ_ERAS[0].upgradeCost);
        eraEndSec[1] = t;
        era = 2;
        eraStartSec[2] = t;
        chooseDoctrinePerk(empire, 1, profile.picks[0]);
      }
      continue;
    }

    // ================= ERAS 2..6: 古代 → 中世 → 近代 → 現代 → 近未来 =================
    // Total crew count = Era 1 rescued + Era2..6 built crew posts + recruited Era crew (capped at era * 4)
    const builtCrewPosts = (['henchman_1', 'henchman_2', 'bodyguard_post', 'henchman_3'] as const).filter((id) =>
      built.has(id)
    ).length;
    const totalCrew = Math.min(era * CREW_PER_ERA, rescued + builtCrewPosts + recruitedCrewCount);

    // Strategic crew role split (~30% operate, ~15% defend, ~55% gather)
    const defendCount = Math.min(totalCrew, Math.max(1, Math.round(totalCrew * 0.15)));
    const operateSlots = Math.min(Math.max(0, totalCrew - defendCount), Math.round(totalCrew * 0.30));
    const gatherCount = Math.max(0, totalCrew - defendCount - operateSlots);

    const operatedIds = new Set<FacilityId>();
    for (const fid of operatorPriority) {
      if (operatedIds.size >= operateSlots) break;
      if (built.has(fid)) operatedIds.add(fid);
    }

    // 1. Passive facility production using actual Era Tier Stats & Operator Multiplier (+45% & auto-collect!)
    const baseCollectEff = era >= 5 ? 1.0 : era === 4 ? 0.90 : 0.78;
    let workshopHarvestBonus = 0;
    if (built.has('stone_workshop')) {
      const wsDef = facById.get('stone_workshop')!;
      workshopHarvestBonus = getFacilityTierStats(
        wsDef,
        facilityTier.get('stone_workshop') ?? 1,
        operatedIds.has('stone_workshop')
      ).workshopHarvestBonus;
    }

    for (const def of STAGE1_FACILITIES) {
      if (!built.has(def.id)) continue;
      const tier = facilityTier.get(def.id) ?? def.unlockHqLevel;
      const hasOp = operatedIds.has(def.id);
      const stats = getFacilityTierStats(def, tier, hasOp);
      const collectEff = hasOp ? 1.0 : baseCollectEff;

      if (def.kind === 'shop') {
        const effRate =
          (techBonuses.customerSpawnMult * doc.customerSpeedMult * stats.operatorCycleMult) /
          Math.max(0.5, stats.cycleTime);
        const avgMobSpend = 1.15;
        const cashPerSec = stats.cashPerCycle * avgMobSpend * incomeMult * effRate * collectEff;
        inv.cash += cashPerSec * dt;
        if (doc.mobTipChance > 0) {
          inv.cash += cashPerSec * doc.mobTipChance * doc.mobTipCashMult * 0.5 * dt;
        }
      } else if (def.kind === 'vault') {
        const cashPerSec =
          (stats.cashPerCycle * incomeMult * stats.operatorCycleMult * collectEff) /
          Math.max(0.5, stats.cycleTime);
        inv.cash += cashPerSec * dt;
      } else if (def.kind === 'generator') {
        const rate = (autoSpeedMult * hearthMult * stats.operatorCycleMult * collectEff) / Math.max(0.5, stats.cycleTime);
        if (stats.woodPerCycle) inv.wood += stats.woodPerCycle * doc.generatorYieldMult * rate * dt;
        if (stats.stonePerCycle) inv.stone += stats.stonePerCycle * doc.generatorYieldMult * rate * dt;
        if (stats.meatPerCycle) inv.meat += stats.meatPerCycle * doc.generatorYieldMult * rate * dt;
        if (stats.furPerCycle) inv.fur += stats.furPerCycle * doc.generatorYieldMult * rate * dt;
        if (stats.scrapPerCycle) inv.scrap += stats.scrapPerCycle * doc.generatorYieldMult * rate * dt;
        if (stats.icePerCycle) inv.ice += stats.icePerCycle * doc.generatorYieldMult * rate * dt;
        if (stats.secondaryCashPerCycle) inv.cash += stats.secondaryCashPerCycle * incomeMult * rate * dt;
      }
    }

    // 2. Active Player + Gather Crew (+35% speed, +25% yield) + Ring 3-4 frontier nodes
    const cleaveMult = era >= 3 ? 1.30 : 1.0;
    const droneMult = era >= 5 ? 1.24 : 1.0;
    const crewGatherMult = 1 + gatherCount * 0.085;
    const activeGatherMult =
      yieldMult *
      techBonuses.harvestSpeedMult *
      (1 + upgrades.power * 0.06) *
      (1 + workshopHarvestBonus) *
      cleaveMult *
      droneMult *
      crewGatherMult *
      (1 / doc.nodeRespawnMult) *
      0.42;

    const toolTier = techBonuses.toolTier;
    const unlockedCount = grid.unlockedSectorIds.length;
    const timberFactor = toolTier >= 2 ? (unlockedCount >= 14 ? 4 : 2) : 0;
    const ironFactor = toolTier >= 3 ? (unlockedCount >= 24 ? 5 : 2) : 0;
    const goldFactor = toolTier >= 4 ? (unlockedCount >= 32 ? 6 : 4) : 0;

    inv.wood += (10 * branchWoodPerSec * 0.30 + timberFactor * timberWoodPerSec) * activeGatherMult * dt;
    inv.stone += (6 + (unlockedCount >= 12 ? 2 : 0)) * stonePerSec * activeGatherMult * 0.28 * dt;
    inv.meat += 3 * beastMeatPerSec * activeGatherMult * 0.18 * dt;
    inv.fur += 3 * beastFurPerSec * activeGatherMult * 0.18 * dt;
    if (toolTier >= 2) {
      inv.scrap += timberFactor * timberScrapPerSec * activeGatherMult * dt;
    }
    if (toolTier >= 3) {
      const scrapGain = ironFactor * ironScrapPerSec * activeGatherMult * dt;
      const iceGain = ironFactor * ironIcePerSec * activeGatherMult * dt;
      inv.scrap += scrapGain;
      inv.ice += iceGain;
      if (doc.surplusSellMult > 1) {
        inv.cash += iceGain * 14 * (doc.surplusSellMult - 1);
      }
    }
    if (toolTier >= 4) {
      const scrapGain = goldFactor * goldScrapPerSec * activeGatherMult * dt;
      const iceGain = goldFactor * goldIcePerSec * activeGatherMult * dt;
      inv.scrap += scrapGain;
      inv.ice += iceGain;
      if (doc.surplusSellMult > 1) {
        inv.cash += iceGain * 14 * (doc.surplusSellMult - 1);
      }
    }

    // Periodic Golden Bonus Crates & Raid/Camp combat bounties (~every 45s)
    if (t % 45 === 0) {
      inv.cash += (65 + era * 45) * doc.enemyDropMult;
      if (toolTier >= 2) inv.scrap += 4 + era;
      if (toolTier >= 3) inv.ice += 3 + Math.floor(era * 0.8);
    }

    // 3. Recruit Era crew up to cap (era * 4)
    if (totalCrew < era * CREW_PER_ERA) {
      const recCost = computeCrewRecruitCost(era, recruitedCrewCount);
      if (canPay(inv, recCost)) {
        pay(inv, recCost);
        recruitedCrewCount += 1;
      }
    }

    // 4. Build Era Facilities unlocked up to current Era
    const eraFacilities = STAGE1_FACILITIES.filter(
      (f) => f.unlockHqLevel <= era && !built.has(f.id)
    );
    for (const def of eraFacilities) {
      if (canPay(inv, def.cost)) {
        pay(inv, def.cost);
        built.add(def.id);
        facilityTier.set(def.id, def.unlockHqLevel);
        break;
      }
    }

    // 5. Research Techs unlocked up to current Era
    const eraTechs = TECH_TREE.filter(
      (td) =>
        td.requiredEra <= era &&
        !techSet.has(td.id) &&
        td.prerequisiteTechIds.every((p) => techSet.has(p))
    );
    for (const td of eraTechs) {
      const effCost = getEffectiveTechCost(td.id, doc.techCostMult);
      if (canPay(inv, effCost)) {
        pay(inv, effCost);
        techs.push(td.id);
        techSet.add(td.id);
        break;
      }
    }

    // 6. Boss Systematic Upgrades unlocked in current Era
    for (const k of ['income', 'carry', 'power', 'speed'] as const) {
      if (upgrades[k] >= 8) continue;
      const tier = getSystematicUpgradeTier(k, upgrades[k]);
      if (tier.minEra > era) continue;
      if (tier.requiredFacility && !built.has(tier.requiredFacility)) continue;
      if (tier.requiredTech && !techSet.has(tier.requiredTech)) continue;
      if (canPay(inv, tier.cost)) {
        pay(inv, tier.cost);
        upgrades[k] += 1;
        break;
      }
    }

    // 7. Territory Expansion (Ring 2 -> Ring 3 -> Ring 4 up to current Era milestone)
    const eraMilestone = ERA_PROGRESSION_MILESTONES[era as 2 | 3 | 4 | 5 | 6];
    const unlockedNow = grid.unlockedSectorIds.length;
    if (unlockedNow < eraMilestone.sectors) {
      const candidateSector = grid.sectors.find(
        (s) => (s.minEra ?? 1) <= era && isSectorUnlockable(grid, s)
      );
      if (candidateSector) {
        const secCost = getEffectiveSectorCost(grid, candidateSector);
        if (canPay(inv, secCost)) {
          pay(inv, secCost);
          grid.unlockedSectorIds.push(candidateSector.id);
        }
      }
    }

    // 8. Facility Era Upgrades (evolve existing built buildings up to current Era milestone!)
    const upgradedFacilitiesCount = STAGE1_FACILITIES.filter(
      (f) => built.has(f.id) && (facilityTier.get(f.id) ?? f.unlockHqLevel) >= era
    ).length;

    const wantMoreUpgrades = upgradedFacilitiesCount < eraMilestone.upgradedFacilities;
    if (wantMoreUpgrades) {
      const upgradable = STAGE1_FACILITIES.filter((f) => {
        if (!built.has(f.id)) return false;
        const curTier = facilityTier.get(f.id) ?? f.unlockHqLevel;
        return curTier < era;
      }).sort((a, b) => {
        const tA = facilityTier.get(a.id) ?? a.unlockHqLevel;
        const tB = facilityTier.get(b.id) ?? b.unlockHqLevel;
        if (tA !== tB) return tA - tB;
        const pA = a.kind === 'vault' || a.kind === 'shop' ? 0 : a.kind === 'generator' ? 1 : 2;
        const pB = b.kind === 'vault' || b.kind === 'shop' ? 0 : b.kind === 'generator' ? 1 : 2;
        return pA - pB;
      });

      for (const f of upgradable) {
        const curTier = facilityTier.get(f.id) ?? f.unlockHqLevel;
        const nextTier = (curTier + 1) as EraLevel;
        const upCost = getFacilityEraUpgradeCost(f, nextTier);
        if (canPay(inv, upCost)) {
          pay(inv, upCost);
          facilityTier.set(f.id, nextTier);
          break;
        }
      }
    }

    // Verify no NaN / Infinity poisoning anywhere in simulation inventory
    for (const [itemKey, amount] of Object.entries(inv)) {
      if (!Number.isFinite(amount)) {
        throw new Error(`Non-finite inventory detected for ${itemKey} at t=${t}, era=${era} (${profile.name})`);
      }
    }

    // 9. HQ Era Evolution (requires milestones: sectors, upgraded facilities, era techs + HQ cost)
    const allEraFacilitiesBuilt = eraFacilities.length === 0;
    const sectorsMet = grid.unlockedSectorIds.length >= eraMilestone.sectors;
    const upgradedMet =
      STAGE1_FACILITIES.filter(
        (f) => built.has(f.id) && (facilityTier.get(f.id) ?? f.unlockHqLevel) >= era
      ).length >= eraMilestone.upgradedFacilities;
    const eraTechIds = TECH_TREE.filter((td) => td.requiredEra === era).map((td) => td.id);
    const eraTechsDoneCount = eraTechIds.filter((id) => techSet.has(id)).length;
    const techsMet = eraTechsDoneCount >= eraMilestone.eraTechs && eraTechs.length === 0;

    if (allEraFacilitiesBuilt && sectorsMet && upgradedMet && techsMet) {
      const hqDef = STAGE1_HQ_ERAS[era - 1];
      if (canPay(inv, hqDef.upgradeCost)) {
        pay(inv, hqDef.upgradeCost);
        eraEndSec[era] = t;
        if (era >= 6) {
          victory = true;
        } else {
          era = (era + 1) as EraLevel;
          eraStartSec[era] = t;
          if (era === 4) chooseDoctrinePerk(empire, 2, profile.picks[1]);
          if (era === 6) chooseDoctrinePerk(empire, 3, profile.picks[2]);
        }
      }
    }
  }

  const eraDurationsMin = {} as Record<EraLevel, number>;
  const eraEndTimesMin = {} as Record<EraLevel, number>;
  for (const e of [1, 2, 3, 4, 5, 6] as EraLevel[]) {
    eraEndTimesMin[e] = eraEndSec[e] > 0 ? eraEndSec[e] / 60 : -1;
    eraDurationsMin[e] = eraEndSec[e] > 0 ? (eraEndSec[e] - eraStartSec[e]) / 60 : -1;
  }

  const upgradedToMaxCount = STAGE1_FACILITIES.filter((f) => (facilityTier.get(f.id) ?? 0) >= 6).length;
  const builtCrewPostsEnd = (['henchman_1', 'henchman_2', 'bodyguard_post', 'henchman_3'] as const).filter((id) =>
    built.has(id)
  ).length;
  const crewCountEnd = Math.min(6 * CREW_PER_ERA, rescued + builtCrewPostsEnd + recruitedCrewCount);

  return {
    profile: profile.name,
    step0FireMin: (milestones.step0_fire ?? 999) / 60,
    tutorialDoneMin: (milestones.tutorial_done ?? 999) / 60,
    worker1Min: (milestones.worker_1 ?? 999) / 60,
    worker2Min: (milestones.worker_2 ?? 999) / 60,
    eraDurationsMin,
    eraEndTimesMin,
    totalMin: victory ? t / 60 : -1,
    builtCount: built.size,
    upgradedToMaxCount,
    sectorsUnlocked: grid.unlockedSectorIds.length,
    crewCount: crewCountEnd,
    techCount: techs.length,
    upgrades,
  };
}

function main(): void {
  console.log('=== Full 6-Era Civilization Balance Simulation (Normal 1.0x, Target 25–35 min/Era) ===\n');
  const results = PROFILES.map(runProfileSim);

  for (const r of results) {
    console.log(`--- Profile: ${r.profile} ---`);
    console.log(
      `  Era 1 Opening: Step0=${r.step0FireMin.toFixed(1)}m | W1=${r.worker1Min.toFixed(1)}m -> W2=${r.worker2Min.toFixed(1)}m | TutDone=${r.tutorialDoneMin.toFixed(1)}m`
    );
    for (const e of [1, 2, 3, 4, 5, 6] as EraLevel[]) {
      const def = STAGE1_HQ_ERAS[e - 1];
      const dur = r.eraDurationsMin[e];
      const end = r.eraEndTimesMin[e];
      const flag = dur >= 25 && dur <= 35 ? '✅' : dur > 0 ? '⚠️' : '❌';
      console.log(
        `  ${flag} Era ${e} (${def.eraName}): ${dur >= 0 ? dur.toFixed(1) : 'N/A'} min  (cumulative: ${end >= 0 ? end.toFixed(1) : 'N/A'} min)`
      );
    }
    console.log(
      `  TOTAL: ${r.totalMin >= 0 ? r.totalMin.toFixed(1) : 'INCOMPLETE'} min | Facilities: ${r.builtCount}/${STAGE1_FACILITIES.length} (Era6 max:${r.upgradedToMaxCount}) | Sectors: ${r.sectorsUnlocked}/40 | Crew: ${r.crewCount}/24 | Techs: ${r.techCount}/${TECH_TREE.length} | Upgrades: spd=${r.upgrades.speed} yield=${r.upgrades.carry} pwr=${r.upgrades.power} inc=${r.upgrades.income}\n`
    );
  }

  // Strictly validate standard Balanced profile
  const std = results[0];
  let failed = false;

  if (std.step0FireMin > 1.5) {
    console.error(`[FAIL] Step 0 first fire too slow: ${std.step0FireMin.toFixed(1)} min`);
    failed = true;
  }
  if (std.worker2Min <= std.worker1Min) {
    console.error(`[FAIL] Worker #2 (${std.worker2Min.toFixed(1)}m) must arrive after Worker #1 (${std.worker1Min.toFixed(1)}m)`);
    failed = true;
  }
  for (const e of [1, 2, 3, 4, 5, 6] as EraLevel[]) {
    const dur = std.eraDurationsMin[e];
    if (dur < 25 || dur > 35) {
      console.error(`[FAIL] Standard Era ${e} duration ${dur.toFixed(1)} min outside 25–35 min window!`);
      failed = true;
    }
  }
  if (failed) {
    process.exit(1);
  }
  console.log('[PASS] All 6 Historical Eras land inside the 25–35 min/Era (~30 min standard) pacing window!');
}

main();
