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
import type { ItemCostMap, ItemId } from '../src/data/items';
import {
  STAGE1_FACILITIES,
  STAGE1_HQ_ERAS,
  STAGE1_NODE_PROFILES,
} from '../src/data/stages/stage1_snowlot';
import type { EraLevel } from '../src/data/stages/types';
import { PRIMITIVE_TECH_IDS, TECH_TREE, type TechId } from '../src/data/techTree';
import {
  getBaseFortressAutoSpeedMult,
  getBaseHarvestYieldMultiplier,
  getBaseIncomeMultiplier,
  getSystematicUpgradeTier,
  type UpgradeKey,
} from '../src/data/upgrades';
import { chooseDoctrinePerk, computeDoctrineModifiers } from '../src/sim/empire';
import { createInitialGridState, getEffectiveSectorCost } from '../src/sim/grid';
import {
  BONFIRE_UPGRADE_COSTS,
  ERA2_MIN_BONFIRE,
  ERA2_MIN_POP,
  ERA2_MIN_SECTORS,
  FUEL_PER_WOOD,
  getBonfireFuelBurnPerSec,
  type BonfireLevel,
  type TutorialStep,
} from '../src/sim/primitive';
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
  readonly techCount: number;
  readonly upgrades: Record<UpgradeKey, number>;
}

function canPay(inv: Inv, cost: Readonly<ItemCostMap>): boolean {
  for (const [k, v] of Object.entries(cost)) {
    if (typeof v !== 'number' || v <= 0) continue;
    if ((inv[k as ItemId] ?? 0) < v) return false;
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
  const grid = createInitialGridState(2000, 1500, 1000, 750);
  const inv: Inv = { wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 0 };
  const built = new Set<string>();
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

  const era1BuildOrder = [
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

  // Max ~6 hours simulated cap
  let victory = false;
  while (t < 21600 && !victory) {
    t += dt;
    const techBonuses = computeTechBonuses(techs);
    const doc = computeDoctrineModifiers(empire);
    const yieldMult = getBaseHarvestYieldMultiplier(upgrades.carry) * techBonuses.harvestYieldMult;
    const autoSpeedMult =
      getBaseFortressAutoSpeedMult(upgrades.carry) * techBonuses.autoGeneratorSpeedMult;
    const hasGoldVault = built.has('gold_vault');
    const hasNeoExchange = built.has('neo_stock_exchange');
    const feverIncomeAvg = era >= 6 ? 1.15 : 1.08;
    const incomeMult =
      getBaseIncomeMultiplier(upgrades.income, hasGoldVault, hasNeoExchange) *
      doc.incomeMult *
      techBonuses.globalAllBonusMult *
      feverIncomeAvg;

    const hearthMult = built.has('cooking_hearth') ? 1.22 : 1.0;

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
        survivors: Array.from({ length: 10 }, (_, idx) => ({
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

      // Unlimited carry removes bonfire drop-off interruptions -> clean, crisp Era 1 uptime
      const coldUptime =
        step < 4
          ? 0.92
          : 0.62 + (built.has('tannery') ? 0.12 : 0) + (techSet.has('fur_clothing') ? 0.10 : 0);
      const workerFactor = 1 + rescued * 0.08 * hearthMult * Math.min(1.5, autoSpeedMult);
      const toolMult =
        techBonuses.harvestSpeedMult * (1 + upgrades.power * 0.08) * Math.min(1.45, yieldMult * 0.72 + 0.28);
      const gatherScale = (step < 4 ? 0.80 : 0.62) * toolMult * coldUptime * Math.min(1.6, workerFactor);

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

      // Housing-cap & sector-gated survivor rescue
      const popCap =
        1 +
        (built.has('straw_tent_1') ? 2 : 0) +
        (built.has('straw_tent_2') ? 3 : 0) +
        (bonfireLevel >= 4 ? 2 : 0) +
        (bonfireLevel >= 5 ? 2 : 0);
      const visibleTotal = (step >= 1 ? 1 : 0) + grid.unlockedSectorIds.length;
      if (rescued < Math.min(10, popCap, visibleTotal)) {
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
      if (chapter === 2 && rescued >= 5 && bonfireLevel >= 3 && techSet.has('stone_tools') && built.has('hunter_lodge')) {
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
    // 1. Passive facility production (shops, vaults, generators)
    // Collection efficiency increases smoothly by Era: Era 2-3 (workers+boss) 0.78, Era 4 (Remote Stream) 0.90, Era 5+ (100% Instant) 1.00
    const collectEff = era >= 5 ? 1.0 : era === 4 ? 0.90 : 0.78;

    for (const def of STAGE1_FACILITIES) {
      if (!built.has(def.id)) continue;
      if (def.kind === 'shop') {
        const effRate = (techBonuses.customerSpawnMult * doc.customerSpeedMult) / (def.cycleTime ?? 3);
        const avgMobSpend = 1.15;
        const cashPerSec = (def.cashPerCycle ?? 6) * avgMobSpend * incomeMult * effRate * collectEff;
        inv.cash += cashPerSec * dt;
        if (doc.mobTipChance > 0) {
          inv.cash += cashPerSec * doc.mobTipChance * doc.mobTipCashMult * 0.5 * dt;
        }
      } else if (def.kind === 'vault') {
        const cashPerSec = ((def.cashPerCycle ?? 40) * incomeMult * collectEff) / (def.cycleTime ?? 6);
        inv.cash += cashPerSec * dt;
      } else if (def.kind === 'generator') {
        const rate = (hearthMult * autoSpeedMult * collectEff) / (def.cycleTime ?? 6);
        if (def.woodPerCycle) inv.wood += def.woodPerCycle * doc.generatorYieldMult * rate * dt;
        if (def.stonePerCycle) inv.stone += def.stonePerCycle * doc.generatorYieldMult * rate * dt;
        if (def.meatPerCycle) inv.meat += def.meatPerCycle * doc.generatorYieldMult * rate * dt;
        if (def.furPerCycle) inv.fur += def.furPerCycle * doc.generatorYieldMult * rate * dt;
        if (def.scrapPerCycle) inv.scrap += def.scrapPerCycle * doc.generatorYieldMult * rate * dt;
        if (def.icePerCycle) inv.ice += def.icePerCycle * doc.generatorYieldMult * rate * dt;
      }
    }

    // 2. Active Player + Henchman + Era Ability Gathering (Wood, Stone, Scrap, Ice + Raids/Golden Crate)
    const cleaveMult = era >= 3 ? 1.32 : 1.0;
    const droneMult = era >= 5 ? 1.25 : 1.0;
    const activeGatherMult =
      yieldMult *
      techBonuses.harvestSpeedMult *
      (1 + upgrades.power * 0.06) *
      cleaveMult *
      droneMult *
      (1 / doc.nodeRespawnMult) *
      0.55;

    // Player + henchmen harvest map nodes gated by unlocked Tool Tier (actual map node counts!)
    const tier = techBonuses.toolTier;
    inv.wood += (10 * branchWoodPerSec * 0.32 + (tier >= 2 ? 2 * timberWoodPerSec : 0)) * activeGatherMult * dt;
    inv.stone += 5 * stonePerSec * activeGatherMult * 0.25 * dt;
    if (tier >= 2) {
      inv.scrap += 2 * timberScrapPerSec * activeGatherMult * dt;
    }
    if (tier >= 3) {
      const scrapGain = 2 * ironScrapPerSec * activeGatherMult * dt;
      const iceGain = 2 * ironIcePerSec * activeGatherMult * dt;
      inv.scrap += scrapGain;
      inv.ice += iceGain;
      if (doc.surplusSellMult > 1) {
        inv.cash += iceGain * 14 * (doc.surplusSellMult - 1);
      }
    }
    if (tier >= 4) {
      const scrapGain = 4 * goldScrapPerSec * activeGatherMult * dt;
      const iceGain = 4 * goldIcePerSec * activeGatherMult * dt;
      inv.scrap += scrapGain;
      inv.ice += iceGain;
      if (doc.surplusSellMult > 1) {
        inv.cash += iceGain * 14 * (doc.surplusSellMult - 1);
      }
    }

    // Periodic Golden Bonus Crates & Raid/Camp combat bounties (~every 45s)
    if (t % 45 === 0) {
      inv.cash += (65 + era * 45) * doc.enemyDropMult;
      if (tier >= 2) inv.scrap += 3 + era;
      if (tier >= 3) inv.ice += 2 + Math.floor(era * 0.8);
    }

    // 3. Build Era Facilities unlocked up to current Era
    const eraFacilities = STAGE1_FACILITIES.filter(
      (f) => f.unlockHqLevel <= era && !built.has(f.id)
    );
    for (const def of eraFacilities) {
      if (canPay(inv, def.cost)) {
        pay(inv, def.cost);
        built.add(def.id);
        break;
      }
    }

    // 4. Research Techs unlocked up to current Era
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

    // 5. Boss Systematic Upgrades unlocked in current Era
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

    // 6. HQ Era Evolution (once current Era's facilities & key tool tech are built, save for next Era!)
    const allEraFacilitiesBuilt = eraFacilities.length === 0;
    const allEraTechsDone = eraTechs.length === 0;
    if (allEraFacilitiesBuilt && allEraTechsDone) {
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
    techCount: techs.length,
    upgrades,
  };
}

function main(): void {
  console.log('=== Full 6-Era Civilization Balance Simulation (Normal 1.0x, Target ~30 min/Era) ===\n');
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
      `  TOTAL: ${r.totalMin >= 0 ? r.totalMin.toFixed(1) : 'INCOMPLETE'} min | Facilities: ${r.builtCount}/${STAGE1_FACILITIES.length} | Techs: ${r.techCount}/${TECH_TREE.length} | Upgrades: spd=${r.upgrades.speed} yield=${r.upgrades.carry} pwr=${r.upgrades.power} inc=${r.upgrades.income}\n`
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
