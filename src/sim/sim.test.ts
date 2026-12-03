import { describe, expect, it } from 'vitest';
import { computeDayNightFromTime, DAY_CYCLE_DURATION, getDayNightVisual, updateDayNight } from './dayNight';
import {
  addEmpireScore,
  chooseDoctrinePerk,
  computeDoctrineModifiers,
  getEmpireDisplayTitle,
  resolveDominantPath,
} from './empire';
import {
  createInitialFeverState,
  FEVER_DURATION,
  getFeverMultipliers,
  registerFeverAction,
  updateFever,
} from './fever';
import { hitObstacle } from './obstacles';
import {
  addCarriedOrStash,
  addDirectToInventory,
  consumeItem,
  COSMETIC_BACKPACK_CAP,
  countItemInStack,
  dropStackFractionOnFaint,
  getTotalItemCount,
  popItemFromStack,
  stashAllCarried,
} from './stack';
import { createInitialState, hydrateStateFromSave, serializeStateToSave } from './state';
import { applyDamageToPlayer, getTotalColdResistance, updatePlayerSurvival } from './survival';
import { canUnlockTech, computeTechBonuses, getEffectiveTechCost, purchaseTech } from './tech';

describe('Unlimited direct-to-inventory carry & cosmetic backpack (src/sim/stack.ts)', () => {
  it('stores unlimited resources directly into inventory while capping cosmetic backpack display', () => {
    const stack: Array<'wood' | 'scrap' | 'ice'> = [];
    const inv = { wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 0 };

    addDirectToInventory(stack, inv, 'wood', 50);
    addDirectToInventory(stack, inv, 'scrap', 80);

    expect(inv.wood).toBe(50);
    expect(inv.scrap).toBe(80);
    expect(getTotalItemCount(inv, stack, 'wood')).toBe(50);
    expect(getTotalItemCount(inv, stack, 'scrap')).toBe(80);
    expect(stack.length).toBeLessThanOrEqual(COSMETIC_BACKPACK_CAP);
  });

  it('deducts cleanly from SSOT inventory and trims at most one cosmetic token per consumption', () => {
    const stack: Array<'wood' | 'scrap' | 'ice'> = ['wood', 'ice', 'scrap', 'wood'];
    const inv = { wood: 5, stone: 0, meat: 0, fur: 0, scrap: 2, ice: 1, cash: 50 };

    expect(popItemFromStack(stack, 'ice')).toBe(true);
    expect(stack).toEqual(['wood', 'scrap', 'wood']);

    const consumed = consumeItem(stack, inv, 'wood', 3);
    expect(consumed).toBe(3);
    expect(inv.wood).toBe(2);
    expect(countItemInStack(stack, 'wood')).toBe(1);
  });

  it('keeps helper APIs addCarriedOrStash / stashAllCarried / dropStackFractionOnFaint functional for henchmen', () => {
    const stack: Array<'wood' | 'scrap' | 'ice'> = [];
    const inv = { wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 0 };
    const r = addCarriedOrStash(stack, inv, 'wood', 3, 4);
    expect(r).toEqual({ toBack: 3, toStash: 0 });
    expect(stack).toEqual(['wood', 'wood', 'wood']);

    const henchStack: Array<'wood' | 'scrap' | 'ice'> = ['wood', 'wood', 'scrap', 'ice', 'ice', 'scrap'];
    const dropped = dropStackFractionOnFaint(henchStack, 0.5);
    expect(dropped).toHaveLength(3);
    expect(henchStack).toHaveLength(3);

    const moved = stashAllCarried(henchStack, inv);
    expect(moved.wood).toBe(2);
    expect(moved.scrap).toBe(1);
    expect(henchStack).toHaveLength(0);
  });
});

describe('Obstacles & Tool Tier gating (src/sim/obstacles.ts)', () => {
  it('blocks Tier 2 rubble when player only has Tier 1 primitive tools', () => {
    const state = createInitialState();
    const rubble = state.obstacles.find((o) => o.kind === 'rubble')!;
    const res = hitObstacle(state, rubble, 10, 1, 14);
    expect(res.blocked).toBe(true);
    expect(res.requiredTier).toBe(2);
    expect(rubble.cleared).toBe(false);
  });

  it('clears Tier 1 snow_pile and grants rewards + permanent warm turf bonus', () => {
    const state = createInitialState();
    const snow = state.obstacles.find((o) => o.kind === 'snow_pile')!;
    const res = hitObstacle(state, snow, snow.maxHp + 1, 1, 14);
    expect(res.blocked).toBe(false);
    expect(res.clearedNow).toBe(true);
    expect(snow.cleared).toBe(true);
    expect(state.inventory.cash).toBeGreaterThan(0);
    expect(state.inventory.wood).toBeGreaterThan(0);
  });
});

describe('Cold survival & HP drain (src/sim/survival.ts)', () => {
  it('drains warmth outside warm radius, causes frostbite HP loss, and returns player to HQ on faint without wiping stored inventory', () => {
    const state = createInitialState();
    // Move player far into Zone 4 extreme cold
    state.player.x = 1850;
    state.player.y = 1350;
    state.inventory.wood = 25;
    state.player.carriedStack = ['wood', 'wood', 'scrap', 'ice'];

    // Simulate until frostbite drains warmth to 0
    for (let i = 0; i < 120; i++) {
      updatePlayerSurvival(state, 0.25);
      if (state.player.warmth === 0) break;
    }
    expect(state.player.warmth).toBe(0);

    // Continue until HP hits 0 and player faints back to HQ spawn with a modest 12% penalty
    let fainted = false;
    for (let i = 0; i < 120; i++) {
      const r = updatePlayerSurvival(state, 0.25);
      if (r.fainted) {
        fainted = true;
        expect(r.faintCause).toBe('cold');
        expect(r.droppedCount).toBe(3); // 12% of 25 wood = 3
        break;
      }
    }
    expect(fainted).toBe(true);
    expect(state.player.x).toBe(state.stage.playerSpawnX);
    expect(state.player.y).toBe(state.stage.playerSpawnY);
    expect(state.player.carriedStack).toHaveLength(0);
    expect(state.inventory.wood).toBe(22);
    expect(state.player.hp).toBeGreaterThan(0);
  });

  it('reduces cold drain and enemy damage with thermal_suit / energy_shield tech', () => {
    const state = createInitialState();
    const baseResist = getTotalColdResistance(state);
    state.unlockedTechIds.push('fur_clothing', 'thermal_suit', 'energy_shield');
    state.facilities.tannery.built = true;
    const highResist = getTotalColdResistance(state);
    expect(highResist).toBeGreaterThan(baseResist);
    expect(highResist).toBeGreaterThanOrEqual(0.75);

    const dealt = applyDamageToPlayer(state, 40);
    expect(dealt).toBeLessThan(40);
  });
});

describe('5-Path Empire Doctrine branching (src/sim/empire.ts)', () => {
  it('tracks scores across 5 paths and computes distinct modifiers & titles', () => {
    const state = createInitialState();
    addEmpireScore(state.empire, 'science', 40);
    expect(resolveDominantPath(state.empire.scores)).toBe('science');

    const ok = chooseDoctrinePerk(state.empire, 1, 'science');
    expect(ok).toBe(true);
    // Duplicate tier pick must be rejected
    expect(chooseDoctrinePerk(state.empire, 1, 'combat')).toBe(false);

    const mods = computeDoctrineModifiers(state.empire);
    expect(mods.techCostMult).toBeLessThan(1);
    expect(mods.feverGainMult).toBeGreaterThan(1);
    expect(getEmpireDisplayTitle(state.empire)).toContain('🔬');
  });
});

describe('Civilization 6-Era Tech Tree (src/sim/tech.ts)', () => {
  it('enforces era and prerequisite gates and unlocks Tool Tier 2 on iron_forging', () => {
    const state = createInitialState();
    state.inventory.wood = 200;
    state.inventory.stone = 120;
    state.inventory.cash = 1500;

    // Era 1 cannot unlock Era 2 iron_forging
    expect(canUnlockTech('iron_forging', 1, [], state.inventory, []).ok).toBe(false);

    // Advance to Era 2 -> unlock iron_forging
    state.hqLevel = 2;
    expect(purchaseTech(state, 'iron_forging')).toBe(true);
    expect(computeTechBonuses(state.unlockedTechIds).toolTier).toBe(2);

    // Science discount lowers effective tech cost
    const normalCost = getEffectiveTechCost('steam_heating', 1.0);
    const discounted = getEffectiveTechCost('steam_heating', 0.75);
    expect((discounted.cash ?? 0)).toBeLessThan(normalCost.cash ?? 0);
  });
});

describe('Combo Fever Boss Time (src/sim/fever.ts)', () => {
  it('triggers Boss Time at 100 gauge, grants multipliers, and decays cleanly', () => {
    const fever = createInitialFeverState(90);
    const triggered = registerFeverAction(fever, 15, 1);
    expect(triggered).toBe(true);
    expect(fever.activeTimer).toBe(FEVER_DURATION);

    const mults = getFeverMultipliers(fever, 1.25);
    expect(mults.active).toBe(true);
    expect(mults.speedMult).toBeGreaterThan(1.3);
    expect(mults.harvestMult).toBe(2.0);
    expect(mults.immuneToCold).toBe(true);

    updateFever(fever, FEVER_DURATION + 1);
    expect(fever.activeTimer).toBe(0);
    expect(fever.gauge).toBe(0);
  });
});

describe('Day/Night Cycle (src/sim/dayNight.ts)', () => {
  it('cycles smoothly through dawn -> day -> dusk -> night with colder nights', () => {
    const day = computeDayNightFromTime(DAY_CYCLE_DURATION * 0.35);
    const night = computeDayNightFromTime(DAY_CYCLE_DURATION * 0.85);
    expect(day.phase).toBe('day');
    expect(day.nightIntensity).toBe(0);
    expect(night.phase).toBe('night');
    expect(night.nightIntensity).toBeGreaterThan(0.5);
    expect(night.coldMult).toBeGreaterThan(day.coldMult);

    const visual = getDayNightVisual(night);
    expect(visual.icon).toBe('🌙');
    expect(visual.ambientAlpha).toBeGreaterThan(0.4);

    const wrapped = updateDayNight(night, DAY_CYCLE_DURATION);
    expect(wrapped.phase).toBe('night');
  });
});

describe('Save V2 round-trip hydration (src/sim/state.ts)', () => {
  it('preserves 6-era HQ, 5-path empire, tech tree, obstacles, and folds legacy carriedStack into inventory', () => {
    const s1 = createInitialState();
    s1.hqLevel = 4;
    s1.inventory.scrap = 33;
    s1.inventory.ice = 12;
    s1.unlockedTechIds.push('fire_craft', 'iron_forging', 'power_tools');
    s1.obstacles[0].cleared = true;
    chooseDoctrinePerk(s1.empire, 1, 'commerce');
    chooseDoctrinePerk(s1.empire, 2, 'science');

    const saved = serializeStateToSave(s1);
    // Simulate a legacy save carrying items in carriedStack
    const legacySaved = { ...saved, carriedStack: ['wood', 'scrap', 'ice'] as Array<'wood' | 'scrap' | 'ice'> };
    const s2 = hydrateStateFromSave(legacySaved);

    expect(s2.hqLevel).toBe(4);
    expect(s2.inventory.scrap).toBe(34);
    expect(s2.inventory.ice).toBe(13);
    expect(s2.inventory.wood).toBe(1);
    expect(s2.player.carriedStack).toEqual([]);
    expect(s2.unlockedTechIds).toEqual(['fire_craft', 'iron_forging', 'power_tools']);
    expect(s2.obstacles[0].cleared).toBe(true);
    expect(s2.empire.chosenPerks).toHaveLength(2);
    expect(s2.empire.dominantPath).toBe('science');
  });
});

describe('8-direction heading tracking (src/sim/world.ts)', () => {
  it('turns henchmen/raiders toward actual displacement via shortest arc and ignores idle jitter', async () => {
    const { snapshotPositions, applyMoveAngles } = await import('./world');
    const e = { x: 0, y: 0, moveAngle: Math.PI / 2 };
    const prev = snapshotPositions([e]);
    e.x += 10; // moved east
    for (let i = 0; i < 30; i++) applyMoveAngles([e], prev, 0.05);
    expect(Math.cos(e.moveAngle)).toBeGreaterThan(0.99);

    const idle = { x: 5, y: 5, moveAngle: 1.0 };
    const prevIdle = snapshotPositions([idle]);
    idle.x += 0.01;
    applyMoveAngles([idle], prevIdle, 0.016);
    expect(idle.moveAngle).toBe(1.0);
  });
});
