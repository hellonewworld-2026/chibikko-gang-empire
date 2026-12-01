/**
 * Headless Era 1 balance verification bot (`npm run sim:balance`).
 *
 * Uses the real data tables (Bonfire Lv 1-5 costs, 10 Era 1 facilities, 1.35x sector costs,
 * 4 primitive techs, slow node respawn rates, bonfire fuel drain) to verify that an active
 * player completes:
 *   - Chapter 0 (Whiteout-Survival opening) in <= 3.5 minutes
 *   - Full Era 1 (all 5 Era 2 conditions) in 60–90 minutes
 */
import type { ItemCostMap, ItemId } from '../src/data/items';
import { STAGE1_FACILITIES, STAGE1_NODE_PROFILES } from '../src/data/stages/stage1_snowlot';
import { PRIMITIVE_TECH_IDS, TECH_TREE } from '../src/data/techTree';
import { createInitialGridState, getEffectiveSectorCost } from '../src/sim/grid';
import {
  BONFIRE_UPGRADE_COSTS,
  ERA2_MIN_BONFIRE,
  ERA2_MIN_POP,
  ERA2_MIN_SECTORS,
  FUEL_PER_WOOD,
  getBonfireFuelBurnPerSec,
  type BonfireLevel,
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

  let t = 0; // seconds
  const dt = 1;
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

  // Realistic active-player gather rates constrained by slow node respawn & cold trips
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
    const isBlizzard = chapter === 0 || (t % 300 > 240);
    const hasFireCraft = techs.has('fire_craft');
    const hasStoneTools = techs.has('stone_tools');
    const toolMult = hasStoneTools ? 1.2 : 1.0;
    const hearthMult = built.has('cooking_hearth') ? 1.22 : 1.0;

    // 1. Bonfire fuel drain & wood stoking
    const fakePrim = {
      chapter: chapter as 0 | 1 | 2 | 3 | 4,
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
        minChapter: 0 as const,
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

    // 2. Active player + rescued workers gathering (throttled by node respawn & cold travel)
    // Core 5x5 already has 5 warm fallen_branch nodes (+1 at edge) available immediately in Ch 0!
    const activeNodesWood = chapter === 0 ? 5 : Math.min(6, 4 + grid.unlockedSectorIds.length * 0.3);
    const activeNodesStone = chapter >= 1 ? Math.min(4, 1 + grid.unlockedSectorIds.length * 0.45) : 0;
    const activeNodesBeast = chapter >= 2 ? Math.min(3, 1 + Math.max(0, grid.unlockedSectorIds.length - 2) * 0.4) : 0;

    // Cold/travel efficiency factor (core branches in Ch 0 are inside warm turf!)
    const coldUptime =
      chapter === 0
        ? 0.9
        : 0.55 + (built.has('tannery') ? 0.12 : 0) + (techs.has('fur_clothing') ? 0.12 : 0);
    const workerFactor = 1 + rescued * 0.08 * hearthMult;

    // Effective gather capped by respawn pool + human travel/combat overhead
    const gatherScale = (chapter === 0 ? 0.78 : 0.62) * toolMult * coldUptime * Math.min(1.5, workerFactor);
    inv.wood += activeNodesWood * woodNodeYieldPerSec * gatherScale * dt;
    inv.stone += activeNodesStone * stoneNodeYieldPerSec * gatherScale * dt;
    inv.meat += activeNodesBeast * beastMeatPerSec * gatherScale * dt;
    inv.fur += activeNodesBeast * beastFurPerSec * gatherScale * dt;

    // 3. Automated primitive generators (with realistic player pickup cadence ~0.75)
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

    // 4. Rescue survivors as chapters & sectors open
    const maxRescuable =
      chapter === 0 ? 3 : Math.min(10, 3 + Math.floor(grid.unlockedSectorIds.length * 0.9));
    if (rescued < maxRescuable && t >= 25 + rescued * 90) {
      rescued += 1;
    }

    // 5. Build Era 1 facilities in chapter order
    const buildOrder = [
      'straw_tent_1',
      'branch_camp',
      'stone_quarry',
      'straw_tent_2',
      'hunter_lodge',
      'cooking_hearth',
      'stone_workshop',
      'tannery',
      'watch_tower',
      'ancestral_totem',
    ];
    for (const id of buildOrder) {
      if (built.has(id)) continue;
      const def = facById.get(id)!;
      if ((def.minChapter ?? 0) > chapter) continue;
      if (canPay(inv, def.cost)) {
        pay(inv, def.cost);
        built.add(id);
        break;
      }
    }

    // 6. Unlock adjacent snow sectors (up to 8 for Era 2)
    if (chapter >= 1 && grid.unlockedSectorIds.length < ERA2_MIN_SECTORS) {
      const nextSec = grid.sectors[grid.unlockedSectorIds.length];
      const secCost = getEffectiveSectorCost(grid, nextSec);
      // Sector unlocks are paced alongside stone/bonfire progression
      if (canPay(inv, secCost) && inv.wood > (secCost.wood ?? 0) + 12) {
        pay(inv, secCost);
        grid.unlockedSectorIds.push(nextSec.id);
      }
    }

    // 7. Research 4 primitive techs
    if (chapter >= 1) {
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

    // 8. Upgrade Bonfire Lv 1 -> Lv 5
    if (chapter >= 1 && bonfireLevel < 5) {
      const bCost = BONFIRE_UPGRADE_COSTS[bonfireLevel];
      if (canPay(inv, bCost)) {
        pay(inv, bCost);
        bonfireLevel = (bonfireLevel + 1) as BonfireLevel;
        milestones[`bonfire_lv${bonfireLevel}`] = t;
      }
    }

    // 9. Tribal raids in Ch 3 & Chieftain fight in Ch 4
    if (chapter >= 3 && raidsRepelled < 3 && t % 240 === 0) {
      raidsRepelled += 1;
    }
    if (
      chapter >= 4 &&
      !chieftainDefeated &&
      bonfireLevel >= ERA2_MIN_BONFIRE &&
      techs.size >= PRIMITIVE_TECH_IDS.length &&
      grid.unlockedSectorIds.length >= ERA2_MIN_SECTORS &&
      rescued >= ERA2_MIN_POP
    ) {
      // Final northern frontier expedition + boss battle (~4 min)
      t += 240;
      chieftainDefeated = true;
    }

    // 10. Chapter transitions
    if (chapter === 0 && stoked >= 3 && rescued >= 2 && built.has('straw_tent_1')) {
      chapter = 1;
      milestones.ch0_done = t;
    }
    if (
      chapter === 1 &&
      grid.unlockedSectorIds.length >= 3 &&
      bonfireLevel >= 2 &&
      built.has('branch_camp') &&
      built.has('stone_quarry')
    ) {
      chapter = 2;
      milestones.ch1_done = t;
    }
    if (
      chapter === 2 &&
      rescued >= 5 &&
      bonfireLevel >= 3 &&
      techs.has('stone_tools') &&
      built.has('hunter_lodge')
    ) {
      chapter = 3;
      milestones.ch2_done = t;
    }
    if (
      chapter === 3 &&
      bonfireLevel >= 4 &&
      built.has('tannery') &&
      built.has('watch_tower') &&
      raidsRepelled >= 3
    ) {
      chapter = 4;
      milestones.ch3_done = t;
    }

    // Check Era 2 Dawn!
    const era2Ready =
      bonfireLevel >= ERA2_MIN_BONFIRE &&
      rescued >= ERA2_MIN_POP &&
      grid.unlockedSectorIds.length >= ERA2_MIN_SECTORS &&
      techs.size >= PRIMITIVE_TECH_IDS.length &&
      chieftainDefeated;
    if (era2Ready) {
      milestones.era2_dawn = t;
      break;
    }
  }

  const fmt = (sec?: number): string => (sec !== undefined ? `${(sec / 60).toFixed(1)} min` : 'NOT REACHED');
  console.log('=== Era 1 Primitive Balance Simulation ===');
  console.log(`Ch 0 Opening done : ${fmt(milestones.ch0_done)} (target <= 3.5 min)`);
  console.log(`Ch 1 Settlement   : ${fmt(milestones.ch1_done)}`);
  console.log(`Ch 2 Hunt & Stone : ${fmt(milestones.ch2_done)}`);
  console.log(`Ch 3 Cold & Raids : ${fmt(milestones.ch3_done)}`);
  console.log(`Ch 4 Era 2 Dawn   : ${fmt(milestones.era2_dawn)} (target 60–90 min)`);
  console.log(
    `Final: Bonfire Lv.${bonfireLevel}, Pop ${rescued}, Sectors ${grid.unlockedSectorIds.length}, Techs ${techs.size}/4, Built ${built.size}/10`
  );

  const ch0Min = (milestones.ch0_done ?? 9999) / 60;
  const totalMin = (milestones.era2_dawn ?? 9999) / 60;
  if (ch0Min > 3.5) {
    console.error(`[FAIL] Chapter 0 too slow: ${ch0Min.toFixed(1)} min > 3.5 min`);
    process.exit(1);
  }
  if (totalMin < 60 || totalMin > 90) {
    console.error(`[FAIL] Era 1 completion ${totalMin.toFixed(1)} min outside 60–90 min target!`);
    process.exit(1);
  }
  console.log('[PASS] Era 1 pacing verified within target window!');
}

runBalanceSim();
