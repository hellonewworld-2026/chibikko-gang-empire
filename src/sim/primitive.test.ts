import { describe, expect, it } from 'vitest';
import { PRIMITIVE_TECH_IDS } from '../data/techTree';
import { checkEra2Requirements, evaluatePrimitiveChapter, getRescuedPopulation } from './primitive';
import { createInitialState, hydrateStateFromSave, isHqUpgradeReadyToShow, serializeStateToSave } from './state';
import { updateSimulation } from './world';

describe('Primitive Era Reboot (src/sim/primitive.ts)', () => {
  it('starts in Chapter 0 with low bonfire fuel, frozen survivors, and NO lemonade stand in Era 1', () => {
    const state = createInitialState();
    expect(state.hqLevel).toBe(1);
    expect(state.primitive.chapter).toBe(0);
    expect(state.primitive.bonfireLevel).toBe(1);
    expect(state.primitive.bonfireFuel).toBeLessThan(40);

    const ch0Survivors = state.primitive.survivors.filter((s) => s.minChapter === 0);
    expect(ch0Survivors.length).toBeGreaterThanOrEqual(3);

    const lemonade = state.stage.facilities.find((f) => f.id === 'lemonade_stand')!;
    expect(lemonade.unlockHqLevel).toBeGreaterThan(1);

    const era1Facilities = state.stage.facilities.filter((f) => f.unlockHqLevel === 1);
    expect(era1Facilities.length).toBe(10);
    expect(isHqUpgradeReadyToShow(state)).toBe(false);
  });

  it('stokes bonfire with wood, thaws frozen survivors into workers, and advances Ch 0 -> Ch 1', () => {
    const state = createInitialState();
    state.inventory.wood = 20;

    // Stand near bonfire to auto-stoke 3 times
    state.player.x = state.stage.hqX;
    state.player.y = state.stage.hqY + 45;
    for (let i = 0; i < 40; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 0.05);
    }
    expect(state.primitive.openingWoodStoked).toBeGreaterThanOrEqual(3);
    expect(state.primitive.bonfireFuel).toBeGreaterThan(50);

    // Rescue 2 frozen survivors by standing near each for >2.0s
    for (const surv of state.primitive.survivors.slice(0, 2)) {
      state.player.x = surv.x;
      state.player.y = surv.y;
      for (let i = 0; i < 60; i++) {
        updateSimulation(state, { x: 0, y: 0 }, 0.05);
      }
      expect(surv.rescued).toBe(true);
    }
    expect(getRescuedPopulation(state.primitive)).toBe(2);
    expect(state.henchmen.length).toBe(2);

    // Build straw_tent_1 -> advances to Chapter 1
    state.facilities.straw_tent_1.built = true;
    expect(evaluatePrimitiveChapter(state)).toBe(1);
  });

  it('blocks Era 2 evolution until ALL 5 multi-conditions are satisfied', () => {
    const state = createInitialState();
    // Even with huge wood/stone/fur, Era 2 stays locked!
    state.inventory.wood = 9999;
    state.inventory.stone = 9999;
    state.inventory.fur = 9999;
    expect(isHqUpgradeReadyToShow(state)).toBe(false);
    expect(checkEra2Requirements(state).allMet).toBe(false);

    // Satisfy 4 of 5 -> still locked without chieftain defeat!
    state.primitive.bonfireLevel = 5;
    for (let i = 0; i < 8; i++) state.primitive.survivors[i].rescued = true;
    state.grid.unlockedSectorIds = state.grid.sectors.slice(0, 8).map((s) => s.id);
    state.unlockedTechIds = [...PRIMITIVE_TECH_IDS];
    expect(checkEra2Requirements(state).allMet).toBe(false);
    expect(isHqUpgradeReadyToShow(state)).toBe(false);

    // Defeat Rival Chieftain -> all 5 met, Era 2 Dawn unlocks!
    state.primitive.chieftainDefeated = true;
    expect(checkEra2Requirements(state).allMet).toBe(true);
    expect(isHqUpgradeReadyToShow(state)).toBe(true);
  });

  it('round-trips primitive progress and unlocked sectors cleanly through save/load', () => {
    const state = createInitialState();
    state.primitive.chapter = 2;
    state.primitive.bonfireLevel = 3;
    state.primitive.bonfireFuel = 66;
    state.primitive.openingWoodStoked = 5;
    state.primitive.survivors[0].rescued = true;
    state.grid.unlockedSectorIds = ['sec_r1_e', 'sec_r1_w', 'sec_r1_n'];

    const saved = serializeStateToSave(state);
    const restored = hydrateStateFromSave(saved);

    expect(restored.primitive.chapter).toBe(2);
    expect(restored.primitive.bonfireLevel).toBe(3);
    expect(Math.round(restored.primitive.bonfireFuel)).toBe(66);
    expect(getRescuedPopulation(restored.primitive)).toBe(1);
    expect(restored.henchmen.length).toBe(1);
    expect(restored.grid.unlockedSectorIds).toEqual(['sec_r1_e', 'sec_r1_w', 'sec_r1_n']);
    expect(restored.grid.freePlacementUnlocked).toBe(true);
  });
});
