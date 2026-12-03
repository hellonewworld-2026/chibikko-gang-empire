import { describe, expect, it } from 'vitest';
import { PRIMITIVE_TECH_IDS } from '../data/techTree';
import {
  checkEra2Requirements,
  evaluateTutorialStep,
  getPopulationCap,
  getRescuedPopulation,
  isSurvivorVisible,
  isWorldPosRevealed,
} from './primitive';
import {
  checkBossUpgradeEligibility,
  createInitialState,
  hydrateStateFromSave,
  isFacilityUnlockedNow,
  isHqUpgradeReadyToShow,
  isSectorVisibleNow,
  purchaseBossUpgrade,
  serializeStateToSave,
} from './state';
import { updateSimulation } from './world';

describe('Primitive Era Guided Tutorial, Systematic Upgrades & Fog-of-Snow (src/sim/primitive.ts)', () => {
  it('starts ultra-clean at Step 0: no survivors, no build pads, no distant fog nodes, no lemonade', () => {
    const state = createInitialState();
    expect(state.hqLevel).toBe(1);
    expect(state.primitive.tutorialStep).toBe(0);
    expect(state.primitive.bonfireFuel).toBeLessThan(40);

    // Zero survivors visible at Step 0 (no instant multi-worker dump!)
    expect(state.primitive.survivors.filter((s) => isSurvivorVisible(state, s))).toHaveLength(0);
    // Zero build pads unlocked at Step 0
    expect(state.stage.facilities.filter((f) => isFacilityUnlockedNow(state, f))).toHaveLength(0);
    // Zero snow sectors visible at Step 0
    expect(state.grid.sectors.filter((s) => isSectorVisibleNow(state, s))).toHaveLength(0);
    // Distant outer nodes hidden under fog of snow
    const farNode = state.nodes.find((n) => n.kind === 'gold_container')!;
    expect(isWorldPosRevealed(state, farNode.x, farNode.y)).toBe(false);
    // No lemonade stand in Era 1 or Era 2
    const shop = state.stage.facilities.find((f) => f.id === 'lemonade_stand')!;
    expect(shop.unlockHqLevel).toBeGreaterThan(1);
    expect(shop.name).not.toContain('レモネード');
  });

  it('progresses strictly 1-by-1 through Steps 0 -> 7 and earns 1 worker at a time', () => {
    const state = createInitialState();
    state.inventory.wood = 20;

    // Step 0: Stoke bonfire 3 times -> advances to Step 1
    state.player.x = state.stage.hqX;
    state.player.y = state.stage.hqY + 45;
    for (let i = 0; i < 40; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 0.05);
    }
    expect(state.primitive.openingWoodStoked).toBeGreaterThanOrEqual(3);
    expect(state.primitive.tutorialStep).toBe(1);

    // Step 1: ONLY 1 survivor (Chibita) is visible!
    const visibleAtStep1 = state.primitive.survivors.filter((s) => isSurvivorVisible(state, s));
    expect(visibleAtStep1.map((s) => s.id)).toEqual(['surv_1']);

    // Rescue Chibita -> Step 2, ONLY straw_tent_1 unlocks!
    state.player.x = visibleAtStep1[0].x;
    state.player.y = visibleAtStep1[0].y;
    for (let i = 0; i < 60; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 0.05);
    }
    expect(getRescuedPopulation(state.primitive)).toBe(1);
    expect(state.henchmen.length).toBe(1);
    expect(state.primitive.tutorialStep).toBe(2);
    expect(
      state.stage.facilities.filter((f) => isFacilityUnlockedNow(state, f) && !state.facilities[f.id].built).map((f) => f.id)
    ).toEqual(['straw_tent_1']);

    // Step 2 -> 3 -> 4 -> 5 -> 6 -> 7
    state.facilities.straw_tent_1.built = true;
    state.primitive.tutorialStep = evaluateTutorialStep(state);
    expect(state.primitive.tutorialStep).toBe(3);

    state.facilities.branch_camp.built = true;
    state.primitive.tutorialStep = evaluateTutorialStep(state);
    expect(state.primitive.tutorialStep).toBe(4);
    // Step 4 guides strictly to East sector (sec_r1_e)
    expect(state.grid.sectors.filter((s) => isSectorVisibleNow(state, s)).map((s) => s.id)).toEqual(['sec_r1_e']);

    state.grid.unlockedSectorIds.push('sec_r1_e');
    state.primitive.tutorialStep = evaluateTutorialStep(state);
    expect(state.primitive.tutorialStep).toBe(5);
    // Unlocking East sector reveals 2nd survivor (Goro)!
    expect(state.primitive.survivors.filter((s) => isSurvivorVisible(state, s)).map((s) => s.id)).toEqual(['surv_2']);

    state.facilities.stone_quarry.built = true;
    state.primitive.tutorialStep = evaluateTutorialStep(state);
    expect(state.primitive.tutorialStep).toBe(6);

    state.primitive.bonfireLevel = 2;
    state.primitive.tutorialStep = evaluateTutorialStep(state);
    expect(state.primitive.tutorialStep).toBe(7);
  });

  it('enforces systematic boss upgrade gates (no trivial early upgrades) and housing cap', () => {
    const state = createInitialState();
    state.inventory.wood = 500;
    state.inventory.stone = 500;
    state.inventory.cash = 9999;

    // Even with infinite resources, Boss Lv.1 upgrade is locked until Stone Workshop + Bonfire Lv.2!
    const locked = checkBossUpgradeEligibility(state, 'power');
    expect(locked.ok).toBe(false);
    expect(locked.lockedByGate).toBe(true);
    expect(purchaseBossUpgrade(state, 'power')).toBe(false);

    // Unlock Bonfire Lv.2 + build Stone Workshop -> Lv.1 becomes purchasable with Wood+Stone!
    state.primitive.bonfireLevel = 2;
    state.facilities.stone_workshop.built = true;
    expect(checkBossUpgradeEligibility(state, 'power').ok).toBe(true);
    expect(purchaseBossUpgrade(state, 'power')).toBe(true);
    expect(state.upgrades.power).toBe(1);

    // Lv.2 immediately locks behind Bonfire Lv.3 + stone_tools tech!
    expect(checkBossUpgradeEligibility(state, 'power').lockedByGate).toBe(true);

    // Trade income upgrade stays locked until Era 2!
    expect(checkBossUpgradeEligibility(state, 'income').lockedByGate).toBe(true);

    // Housing cap starts at 1, expands with Straw Tents (1 -> 3 -> 4)
    expect(getPopulationCap(state)).toBe(1);
    state.facilities.straw_tent_1.built = true;
    expect(getPopulationCap(state)).toBe(3);
    state.facilities.straw_tent_2.built = true;
    expect(getPopulationCap(state)).toBe(4);
  });

  it('blocks Era 2 evolution until ALL 5 multi-conditions are met and round-trips save cleanly', () => {
    const state = createInitialState();
    expect(state.primitive.survivors).toHaveLength(4);
    state.primitive.bonfireLevel = 5;
    for (let i = 0; i < 4; i++) state.primitive.survivors[i].rescued = true;
    state.grid.unlockedSectorIds = state.grid.sectors.slice(0, 8).map((s) => s.id);
    state.unlockedTechIds = [...PRIMITIVE_TECH_IDS];
    expect(isHqUpgradeReadyToShow(state)).toBe(false);

    state.primitive.chieftainDefeated = true;
    expect(checkEra2Requirements(state).allMet).toBe(true);
    expect(isHqUpgradeReadyToShow(state)).toBe(true);

    state.primitive.tutorialStep = 7;
    const restored = hydrateStateFromSave(serializeStateToSave(state));
    expect(restored.primitive.tutorialStep).toBe(7);
    expect(restored.primitive.bonfireLevel).toBe(5);
    expect(getRescuedPopulation(restored.primitive)).toBe(4);
  });

  it('pays stone/meat/fur on build pads so stone_quarry and Bonfire Lv.2 complete when player stands on pad', async () => {
    const { updateSimulation } = await import('./world');
    const state = createInitialState();
    state.primitive.tutorialStep = 5;
    state.primitive.chapter = 1;
    state.primitive.bonfireFuel = 90;
    state.grid.unlockedSectorIds = ['sec_r1_e'];
    state.facilities.straw_tent_1.built = true;
    state.facilities.branch_camp.built = true;
    state.inventory.wood = 40;
    state.inventory.stone = 20;

    const quarryDef = state.stage.facilities.find((f) => f.id === 'stone_quarry')!;
    state.player.x = quarryDef.padX;
    state.player.y = quarryDef.padY;

    for (let i = 0; i < 120; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 0.05);
      if (state.facilities.stone_quarry.built) break;
    }
    updateSimulation(state, { x: 0, y: 0 }, 0.05);
    expect(state.facilities.stone_quarry.built).toBe(true);
    expect(state.primitive.tutorialStep).toBe(6);

    // Next, stand on Bonfire Lv.2 pad with wood + stone -> upgrades to Lv.2!
    state.inventory.wood = 60;
    state.inventory.stone = 20;
    state.player.x = state.stage.hqPadX;
    state.player.y = state.stage.hqPadY;
    for (let i = 0; i < 180; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 0.05);
      if (state.primitive.bonfireLevel >= 2) break;
    }
    updateSimulation(state, { x: 0, y: 0 }, 0.05);
    expect(state.primitive.bonfireLevel).toBe(2);
    expect(state.primitive.tutorialStep).toBe(7);
  });

  it('hunts wild animals for meat & fur and uses Stone-Age tribal enemy names in Era 1', async () => {
    const { getEnemyDisplayName } = await import('../data/characters');
    const { damageWildAnimal, spawnWildAnimal } = await import('./wildlife');
    const state = createInitialState();
    state.primitive.tutorialStep = 4;
    state.grid.unlockedSectorIds = ['sec_r1_e'];

    expect(getEnemyDisplayName('punk_boy', 1)).toBe('石槍の蛮族');
    expect(getEnemyDisplayName('rival_boss', 1)).toBe('北のマンモス族長');

    const rabbit = spawnWildAnimal(state, 'rabbit', state.stage.hqX + 200, state.stage.hqY);
    const killed = damageWildAnimal(state, rabbit, 100, state.stage.hqX, state.stage.hqY);
    expect(killed).toBe(true);
    expect(state.wildlife.length).toBe(0);
    expect(state.pickups.some((p) => p.type === 'meat' && p.amount >= 1)).toBe(true);
    expect(state.pickups.some((p) => p.type === 'fur' && p.amount >= 1)).toBe(true);
  });
});

