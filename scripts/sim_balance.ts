/**
 * Headless Era 1 balance verification bot (`npm run sim:balance`).
 *
 * Models the exact 7-step guided tutorial, housing cap gating workers,
 * systematic boss upgrades (wood/stone/fur/meat), slow node respawns,
 * bonfire fuel drain, 8 sectors (1.35x curve), 4 primitive techs,
 * 10 Era 1 facilities, 3 tribal raids, and Rival Chieftain fight.
 */
import type { ItemCostMap } from '../src/data/items';
import { STAGE1_FACILITIES, STAGE1_NODE_PROFILES } from '../src/data/stages/stage1_snowlot';
import { PRIMITIVE_TECH_IDS, TECH_TREE } from '../src/data/techTree';
import { getSystematicUpgradeTier, type UpgradeKey } from '../src/data/upgrades';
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

interface Inv {
  wood: number;
  stone: number;
  meat: number;
  fur: number;
}

function canPay(inv: Inv, cost: ItemCostMap): boolean {
  for (const [k, v] of Object.entries(cost)) {
    if (typeof v !== 'number' || v <= 0) continue;
    if ((inv[k as keyof Inv] ?? 0) < v) return false;
  }
  return true;
}

function pay(inv: Inv, cost: ItemCostMap): void {
  for (const [k, v] of Object.entries(cost)) {
    if (typeof v !== 'number' || v <= 0) continue;
    inv[k as keyof Inv] -= v;
  }
}

function runBalanceSim(): void {
  const grid = createInitialGridState(2000, 1500, 1000, 750);
  const inv: Inv = { wood: 0, stone: 0, meat: 0, fur: 0 };
  const built = new Set<string>();
  const techs = new Set<string>();
  const upgrades: Record<UpgradeKey, number> = { speed: 0, carry: 0, power: 0, income: 0 };

  let t = 0;
  const dt = 1;
  let step: TutorialStep = 0;
  let chapter = 0;
  let bonfireLevel: BonfireLevel = 1;
  let fuel = 28;
  let stoked = 0;
  let rescued = 0;
  let raidsRepelled = 0;
  let chieftainDefeated = false;

  const milestones: Record<string, number> = {};
  const facById = new Map(STAGE1_FACILITIES.map((f) => [f.id, f]));
  const techById = new Map(TECH_TREE.map((td) => [td.id, td]));

  const woodNodeYieldPerSec =
    (STAGE1_NODE_PROFILES.fallen_branch.yields.wood ?? 3) /
    STAGE1_NODE_PROFILES.fallen_branch.respawnSec;
  const stoneNodeYieldPerSec =
    (STAGE1_NODE_PROFILES.stone_outcrop.yields.stone ?? 3) /
    STAGE1_NODE_PROFILES.stone_outcrop.respawnSec;
  const beastMeatPerSec =
    (STAGE1_NODE_PROFILES.beast_den.yields.meat ?? 3) /
    STAGE1_NODE_PROFILES.beast_den.respawnSec;
  const beastFurPerSec =
    (STAGE1_NODE_PROFILES.beast_den.yields.fur ?? 2) /
    STAGE1_NODE_PROFILES.beast_den.respawnSec;

  while (t < 7200) {
    t += dt;
    const isBlizzard = step < 4 || t % 300 > 240;
    const hasFireCraft = techs.has('fire_craft');
    const hasStoneTools = techs.has('stone_tools');
    const toolMult = (hasStoneTools ? 1.2 : 1.0) * (1 + upgrades.power * 0.08);
    const hearthMult = built.has('cooking_hearth') ? 1.22 : 1.0;

    // 1. Bonfire fuel drain & wood stoking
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

    // 2. Gathering (respecting Fog of Snow: Stone only after East sector, Beasts only after Step 7+)
    const hasEast = grid.unlockedSectorIds.includes('sec_r1_e');
    const activeNodesWood = step < 4 ? 4.5 : Math.min(6, 4 + grid.unlockedSectorIds.length * 0.3);
    const activeNodesStone = hasEast ? Math.min(4, 1.2 + grid.unlockedSectorIds.length * 0.4) : 0;
    const activeNodesBeast =
      step >= 7 && grid.unlockedSectorIds.length >= 2
        ? Math.min(3, 1 + Math.max(0, grid.unlockedSectorIds.length - 2) * 0.4)
        : 0;

    const coldUptime =
      step < 4
        ? 0.9
        : 0.54 + (built.has('tannery') ? 0.12 : 0) + (techs.has('fur_clothing') ? 0.12 : 0);
    const workerFactor = 1 + rescued * 0.08 * hearthMult;
    const gatherScale = (step < 4 ? 0.78 : 0.6) * toolMult * coldUptime * Math.min(1.5, workerFactor);

    inv.wood += activeNodesWood * woodNodeYieldPerSec * gatherScale * dt;
    inv.stone += activeNodesStone * stoneNodeYieldPerSec * gatherScale * dt;
    inv.meat += activeNodesBeast * beastMeatPerSec * gatherScale * dt;
    inv.fur += activeNodesBeast * beastFurPerSec * gatherScale * dt;

    // 3. Automated primitive generators
    if (built.has('branch_camp')) {
      const f = facById.get('branch_camp')!;
      inv.wood += ((f.woodPerCycle ?? 0) / (f.cycleTime ?? 8)) * hearthMult * 0.72 * dt;
    }
    if (built.has('stone_quarry')) {
      const f = facById.get('stone_quarry')!;
      inv.stone += ((f.stonePerCycle ?? 0) / (f.cycleTime ?? 9)) * hearthMult * 0.72 * dt;
    }
    if (built.has('hunter_lodge')) {
      const f = facById.get('hunter_lodge')!;
      inv.meat += ((f.meatPerCycle ?? 0) / (f.cycleTime ?? 10.5)) * hearthMult * 0.72 * dt;
      inv.fur += ((f.furPerCycle ?? 0) / (f.cycleTime ?? 10.5)) * hearthMult * 0.72 * dt;
    }

    // 4. Housing-cap & sector-gated survivor rescue (strictly 1 by 1!)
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

    // 5. Guided facility building
    const buildOrder = [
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
    for (const id of buildOrder) {
      if (built.has(id)) continue;
      const def = facById.get(id)!;
      if ((def.minTutorialStep ?? 0) > step || (def.minChapter ?? 0) > chapter) continue;
      if (canPay(inv, def.cost)) {
        pay(inv, def.cost);
        built.add(id);
        break;
      }
    }

    // 6. Sector expansion (Step 4: East sector first; Step 7+: remaining up to 8)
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

    // 7. Systematic Boss Upgrades (power/carry/speed up to Lv.2 in Era 1)
    if (built.has('stone_workshop') && bonfireLevel >= 2) {
      for (const k of ['power', 'carry'] as const) {
        if (upgrades[k] >= 2) continue;
        const tier = getSystematicUpgradeTier(k, upgrades[k]);
        if (tier.minBonfireLevel && bonfireLevel < tier.minBonfireLevel) continue;
        if (tier.requiredTech && !techs.has(tier.requiredTech)) continue;
        if (canPay(inv, tier.cost)) {
          pay(inv, tier.cost);
          upgrades[k] += 1;
          break;
        }
      }
    }

    // 8. Research 4 primitive techs (available from Bonfire Lv.2+)
    if (bonfireLevel >= 2) {
      for (const tid of PRIMITIVE_TECH_IDS) {
        if (techs.has(tid)) continue;
        const td = techById.get(tid)!;
        if (!td.prerequisiteTechIds.every((p) => techs.has(p))) continue;
        if (canPay(inv, td.cost)) {
          pay(inv, td.cost);
          techs.add(tid);
          break;
        }
      }
    }

    // 9. Bonfire Lv 1 -> Lv 5 upgrade (from Step 6+)
    if (step >= 6 && bonfireLevel < 5) {
      const bCost = BONFIRE_UPGRADE_COSTS[bonfireLevel];
      if (canPay(inv, bCost)) {
        pay(inv, bCost);
        bonfireLevel = (bonfireLevel + 1) as BonfireLevel;
        milestones[`bonfire_lv${bonfireLevel}`] = t;
      }
    }

    // 10. Guided Tutorial Step advancement
    if (step === 0 && stoked >= 3) { step = 1; milestones.step0_fire = t; }
    if (step === 1 && rescued >= 1) { step = 2; milestones.step1_worker1 = t; }
    if (step === 2 && built.has('straw_tent_1')) { step = 3; }
    if (step === 3 && built.has('branch_camp')) { step = 4; }
    if (step === 4 && grid.unlockedSectorIds.includes('sec_r1_e')) { step = 5; milestones.step4_east = t; }
    if (step === 5 && built.has('stone_quarry')) { step = 6; }
    if (step === 6 && bonfireLevel >= 2) { step = 7; milestones.tutorial_done = t; }

    // 11. Raids & Chieftain
    if (chapter >= 3 && raidsRepelled < 3 && t % 240 === 0) raidsRepelled += 1;
    if (
      chapter >= 4 &&
      !chieftainDefeated &&
      bonfireLevel >= ERA2_MIN_BONFIRE &&
      techs.size >= PRIMITIVE_TECH_IDS.length &&
      grid.unlockedSectorIds.length >= ERA2_MIN_SECTORS &&
      rescued >= ERA2_MIN_POP
    ) {
      t += 240;
      chieftainDefeated = true;
    }

    // 12. Chapter transitions
    if (chapter === 0 && step >= 4) { chapter = 1; milestones.ch0 = t; }
    if (chapter === 1 && step >= 7 && bonfireLevel >= 2 && grid.unlockedSectorIds.length >= 3 && built.has('stone_workshop')) {
      chapter = 2; milestones.ch1 = t;
    }
    if (chapter === 2 && rescued >= 5 && bonfireLevel >= 3 && techs.has('stone_tools') && built.has('hunter_lodge')) {
      chapter = 3; milestones.ch2 = t;
    }
    if (chapter === 3 && bonfireLevel >= 4 && built.has('tannery') && built.has('watch_tower') && raidsRepelled >= 3) {
      chapter = 4; milestones.ch3 = t;
    }

    if (
      bonfireLevel >= ERA2_MIN_BONFIRE &&
      rescued >= ERA2_MIN_POP &&
      grid.unlockedSectorIds.length >= ERA2_MIN_SECTORS &&
      techs.size >= PRIMITIVE_TECH_IDS.length &&
      chieftainDefeated
    ) {
      milestones.era2_dawn = t;
      break;
    }
  }

  const fmt = (sec?: number): string => (sec !== undefined ? `${(sec / 60).toFixed(1)} min` : 'NOT REACHED');
  console.log('=== Era 1 Guided Progression & Balance Simulation ===');
  console.log(`Step 0 First Fire : ${fmt(milestones.step0_fire)} (target <= 1.5 min)`);
  console.log(`Worker #1 (Chibita): ${fmt(milestones.worker_1)}`);
  console.log(`Worker #2 (Goro)  : ${fmt(milestones.worker_2)} (earned via East sector!)`);
  console.log(`Worker #3 (Hana)  : ${fmt(milestones.worker_3)} (earned after Bonfire Lv.2!)`);
  console.log(`Tutorial (Lv.2)   : ${fmt(milestones.tutorial_done)} (target 2–10 min)`);
  console.log(`Ch 2 Hunt & Stone : ${fmt(milestones.ch2)}`);
  console.log(`Ch 3 Cold & Raids : ${fmt(milestones.ch3)}`);
  console.log(`Ch 4 Era 2 Dawn   : ${fmt(milestones.era2_dawn)} (target 25–55 min on Normal 1.0x)`);
  console.log(
    `Final: Bonfire Lv.${bonfireLevel}, Pop ${rescued}, Sectors ${grid.unlockedSectorIds.length}, Techs ${techs.size}/4, Upgrades power=${upgrades.power}/carry=${upgrades.carry}`
  );

  const fireMin = (milestones.step0_fire ?? 999) / 60;
  const w1Min = (milestones.worker_1 ?? 0) / 60;
  const w2Min = (milestones.worker_2 ?? 0) / 60;
  const totalMin = (milestones.era2_dawn ?? 9999) / 60;
  if (fireMin > 1.5) {
    console.error(`[FAIL] Step 0 first fire too slow: ${fireMin.toFixed(1)} min`);
    process.exit(1);
  }
  if (w2Min <= w1Min) {
    console.error(`[FAIL] Worker #2 (${w2Min.toFixed(1)}m) must arrive strictly after Worker #1 (${w1Min.toFixed(1)}m)`);
    process.exit(1);
  }
  if (totalMin < 25 || totalMin > 55) {
    console.error(`[FAIL] Era 1 completion ${totalMin.toFixed(1)} min outside 25–55 min Normal target!`);
    process.exit(1);
  }
  console.log('[PASS] Rebalanced wood economy, guided tutorial & snappy Normal (1.0x) pacing verified!');
}

runBalanceSim();
