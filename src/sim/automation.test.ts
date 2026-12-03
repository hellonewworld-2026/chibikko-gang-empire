import { describe, expect, it, vi } from 'vitest';
import { createGameLoop } from '../core/loop';
import { createInitialState, spawnRescuedSurvivorWorker } from './state';
import { updateSimulation } from './world';

describe('Fortress Progressive Automation & Loop Resilience', () => {
  it('GameLoop recovers from transient onFixedStep and onRender errors without freezing RAF', () => {
    const callbacks: Array<(now: number) => void> = [];
    let nextId = 1;
    let nowMs = 0;
    let stepCalls = 0;
    let renderCalls = 0;

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const loop = createGameLoop({
      requestFrame: (cb) => {
        callbacks.push(cb);
        return nextId++;
      },
      cancelFrame: () => {},
      now: () => nowMs,
      onFixedStep: () => {
        stepCalls += 1;
        if (stepCalls === 1) throw new Error('Transient sim error');
      },
      onRender: () => {
        renderCalls += 1;
        if (renderCalls === 1) throw new Error('Transient render error');
      },
    });

    loop.start();
    expect(callbacks.length).toBe(1);

    // Frame 1: both onFixedStep and onRender throw, yet Frame 2 must still be scheduled!
    nowMs = 20;
    callbacks.shift()!(nowMs);
    expect(loop.isRunning()).toBe(true);
    expect(callbacks.length).toBe(1);

    // Frame 2: continues normally without freezing
    nowMs = 40;
    callbacks.shift()!(nowMs);
    expect(stepCalls).toBeGreaterThanOrEqual(2);
    expect(renderCalls).toBe(2);
    expect(callbacks.length).toBe(1);

    loop.stop();
    errSpy.mockRestore();
  });

  it('Unassigned crew NEVER spend Boss resources (no auto-stoke, no auto-build), strictly gathering & defending', () => {
    const state = createInitialState();
    state.primitive.tutorialStep = 3;
    state.primitive.bonfireFuel = 40;
    state.inventory.wood = 30;
    state.facilities.straw_tent_1.paid = { wood: 1 };
    state.player.x = 700;
    state.player.y = 700;

    const surv = state.primitive.survivors[0];
    surv.rescued = true;
    spawnRescuedSurvivorWorker(state, surv);
    const tentDef = state.stage.facilities.find((f) => f.id === 'straw_tent_1')!;
    state.henchmen[0].x = tentDef.padX + 10;
    state.henchmen[0].y = tentDef.padY + 10;

    const fuelBefore = state.primitive.bonfireFuel;
    for (let i = 0; i < 120; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    // Default unassigned crew must NOT spend wood on bonfire or straw_tent_1!
    expect(state.facilities.straw_tent_1.built).toBe(false);
    expect(state.facilities.straw_tent_1.paid.wood).toBe(1);
    expect(state.primitive.bonfireFuel).toBeLessThanOrEqual(fuelBefore);
    expect(state.inventory.wood).toBeGreaterThanOrEqual(30);
  });

  it('Crew explicitly assigned to develop_hq stokes Era 1 bonfire when fuel is low', () => {
    const state = createInitialState();
    state.primitive.tutorialStep = 3;
    state.primitive.bonfireFuel = 40;
    state.inventory.wood = 10;
    state.player.x = 700;
    state.player.y = 700;

    const surv = state.primitive.survivors[0];
    surv.rescued = true;
    spawnRescuedSurvivorWorker(state, surv);
    state.henchmen[0].assignment = { kind: 'develop_hq' };
    state.henchmen[0].x = state.stage.hqX + 40;
    state.henchmen[0].y = state.stage.hqY + 20;

    const fuelBefore = state.primitive.bonfireFuel;
    for (let i = 0; i < 90; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    expect(state.primitive.bonfireFuel).toBeGreaterThan(fuelBefore + 10);
    expect(state.inventory.wood).toBeLessThan(10);
  });

  it('Rescued worker automatically collects pending wood from built branch_camp into storage', () => {
    const state = createInitialState();
    state.primitive.tutorialStep = 4;
    state.primitive.bonfireFuel = 95;
    state.facilities.branch_camp.built = true;
    state.facilities.branch_camp.pendingWood = 12;
    state.inventory.wood = 20;
    state.player.x = 700;
    state.player.y = 700;

    const surv = state.primitive.survivors[0];
    surv.rescued = true;
    spawnRescuedSurvivorWorker(state, surv);
    state.henchmen[0].x = state.facilities.branch_camp.cashPileX + 10;
    state.henchmen[0].y = state.facilities.branch_camp.cashPileY + 10;

    for (let i = 0; i < 60; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    expect(state.facilities.branch_camp.pendingWood).toBeLessThan(12);
    expect(state.inventory.wood).toBeGreaterThanOrEqual(32);
  });

  it('Crew explicitly assigned to build_facility constructs that facility and returns to gather role', () => {
    const state = createInitialState();
    state.primitive.tutorialStep = 3;
    state.primitive.bonfireFuel = 95;
    state.inventory.wood = 30;
    state.player.x = 700;
    state.player.y = 700;

    const surv = state.primitive.survivors[0];
    surv.rescued = true;
    spawnRescuedSurvivorWorker(state, surv);
    state.henchmen[0].assignment = { kind: 'build_facility', facilityId: 'straw_tent_1' };
    const tentDef = state.stage.facilities.find((f) => f.id === 'straw_tent_1')!;
    state.henchmen[0].x = tentDef.padX + 12;
    state.henchmen[0].y = tentDef.padY + 12;

    for (let i = 0; i < 240; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
      if (state.facilities.straw_tent_1.built) break;
    }

    expect(state.facilities.straw_tent_1.built).toBe(true);
    expect(state.inventory.wood).toBe(22);
    expect(state.henchmen[0].assignment.kind).toBe('gather');
  });

  it('Allows unlimited direct-to-inventory resource gathering beyond old 14-item cap without bonfire drop-off', () => {
    const state = createInitialState();
    state.inventory.wood = 120;
    const branch = state.nodes.find((n) => n.kind === 'fallen_branch')!;
    state.player.x = branch.x + 15;
    state.player.y = branch.y;

    for (let i = 0; i < 150; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    expect(state.inventory.wood).toBeGreaterThan(120);
    expect(state.player.carriedStack.length).toBeLessThanOrEqual(8);
  });

  it('Era 5+ auto-collects vault and generator production directly into inventory without manual pickup', () => {
    const state = createInitialState();
    state.hqLevel = 5;
    state.facilities.gold_vault.built = true;
    state.facilities.scrap_recycler.built = true;
    state.player.x = 100;
    state.player.y = 100;

    const cashBefore = state.inventory.cash;
    const scrapBefore = state.inventory.scrap;

    for (let i = 0; i < 600; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    expect(state.inventory.cash).toBeGreaterThan(cashBefore);
    expect(state.inventory.scrap).toBeGreaterThan(scrapBefore);
    expect(state.facilities.gold_vault.pendingCash).toBe(0);
    expect(state.facilities.scrap_recycler.pendingScrap).toBe(0);
  });

  it('Era 6 Crown Monument pad completion summons Era 6 Final Boss and triggers onVictory once defeated', async () => {
    const { isHqUpgradeReadyToShow } = await import('./state');
    const { onEraBossDefeated, updateEraBoss } = await import('./eraBoss');
    const { getTechsByEra } = await import('../data/techTree');
    const state = createInitialState();
    state.hqLevel = 6;
    state.inventory.cash = 999999;
    state.inventory.wood = 99999;
    state.inventory.stone = 99999;
    state.inventory.scrap = 99999;
    state.inventory.ice = 99999;
    state.player.x = state.stage.hqPadX;
    state.player.y = state.stage.hqPadY;

    // Blocked until Era 6 progression milestones (sectors, upgraded facilities, Era 6 techs) are met
    expect(isHqUpgradeReadyToShow(state)).toBe(false);

    state.grid.unlockedSectorIds = state.grid.sectors.slice(0, 38).map((s) => s.id);
    for (const f of state.stage.facilities.slice(0, 15)) {
      state.facilities[f.id].built = true;
      state.facilities[f.id].eraTier = 6;
    }
    state.unlockedTechIds = getTechsByEra(6).map((t) => t.id);
    expect(isHqUpgradeReadyToShow(state)).toBe(true);

    let victoryCalls = 0;
    const cb = {
      onVictory: () => {
        victoryCalls += 1;
      },
    };
    for (let i = 0; i < 600; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60, cb);
      if (state.eraBoss.phase === 'warning') break;
    }

    expect(state.eraBoss.phase).toBe('warning');
    expect(state.eraBoss.bossId).toBe('era_boss_6');
    expect(state.victoryShown).toBe(false);

    updateEraBoss(state, 10.5, cb);
    expect(state.eraBoss.phase).toBe('active');
    const finalBoss = state.raiders.find((r) => r.eraBossId === 'era_boss_6')!;
    expect(finalBoss).toBeDefined();

    state.raiders = state.raiders.filter((r) => r.id !== finalBoss.id);
    onEraBossDefeated(state, finalBoss, cb);

    expect(state.hqLevel).toBe(6);
    expect(state.victoryShown).toBe(true);
    expect(victoryCalls).toBe(1);
  });

  it('Enforces 4 crew per Era cap, persists strategic assignments & legacy saves safely', async () => {
    const { getEffectiveMaxHp } = await import('./survival');
    const {
      getMaxCrewForEra,
      hydrateStateFromSave,
      parseCrewAssignment,
      recruitCrewMember,
      serializeStateToSave,
      setCrewAssignment,
    } = await import('./state');

    const state = createInitialState();
    expect(getMaxCrewForEra(1)).toBe(4);
    expect(getMaxCrewForEra(2)).toBe(8);
    expect(getMaxCrewForEra(6)).toBe(24);

    // Era 1: rescue all 4 survivors, recruiting is locked until Era 2
    for (const surv of state.primitive.survivors) {
      surv.rescued = true;
      spawnRescuedSurvivorWorker(state, surv);
    }
    expect(state.henchmen.length).toBe(4);
    expect(recruitCrewMember(state)).toBeNull();

    // Advance to Era 2 -> cap becomes 8, recruit 4 more, 5th recruit refused
    state.hqLevel = 2;
    state.inventory.wood = 9999;
    state.inventory.cash = 999999;
    state.facilities.lemonade_stand.built = true;
    for (let i = 0; i < 4; i++) {
      expect(recruitCrewMember(state)).not.toBeNull();
    }
    expect(state.henchmen.length).toBe(8);
    expect(state.recruitedCrewCount).toBe(4);
    expect(recruitCrewMember(state)).toBeNull();

    // Assign all 5 kinds of strategic roles and verify maxHp boost & save/load round-trip
    const baseHpBeforeDefend = getEffectiveMaxHp(state);
    expect(setCrewAssignment(state, state.henchmen[0].id, { kind: 'develop_hq' })).toBe(true);
    expect(setCrewAssignment(state, state.henchmen[1].id, { kind: 'defend' })).toBe(true);
    expect(getEffectiveMaxHp(state)).toBeGreaterThan(baseHpBeforeDefend);
    expect(
      setCrewAssignment(state, state.henchmen[2].id, { kind: 'operate', facilityId: 'lemonade_stand' })
    ).toBe(true);
    expect(
      setCrewAssignment(state, state.henchmen[4].id, {
        kind: 'build_facility',
        facilityId: 'wood_shed',
      })
    ).toBe(true);

    const saved = serializeStateToSave(state);
    const reloaded = hydrateStateFromSave(saved);

    expect(reloaded.henchmen.length).toBe(8);
    expect(reloaded.recruitedCrewCount).toBe(4);
    expect(reloaded.henchmen.find((h) => h.id === state.henchmen[0].id)?.assignment).toEqual({
      kind: 'develop_hq',
    });
    expect(reloaded.henchmen.find((h) => h.id === state.henchmen[1].id)?.assignment).toEqual({
      kind: 'defend',
    });
    expect(reloaded.henchmen.find((h) => h.id === state.henchmen[2].id)?.assignment).toEqual({
      kind: 'operate',
      facilityId: 'lemonade_stand',
    });
    expect(reloaded.henchmen.find((h) => h.id === state.henchmen[4].id)?.assignment).toEqual({
      kind: 'build_facility',
      facilityId: 'wood_shed',
    });

    // Legacy 'auto' -> 'gather', 'guard' -> 'defend' migration
    expect(parseCrewAssignment('auto')).toEqual({ kind: 'gather' });
    expect(parseCrewAssignment('guard')).toEqual({ kind: 'defend' });

    // Legacy over-cap save (e.g. 5 recruited in Era 2 on top of 4 rescued = 9 > cap 8) stays intact
    saved.recruitedCrewCount = 5;
    const overCapReloaded = hydrateStateFromSave(saved);
    expect(overCapReloaded.henchmen.length).toBe(9);
  });

  it('Base raiders damage built facilities, which survive intact and auto-repair if raiders are repelled', async () => {
    const { createRaiderEntity } = await import('./state');
    const state = createInitialState();
    state.hqLevel = 2;
    state.facilities.lemonade_stand.built = true;
    const def = state.stage.facilities.find((f) => f.id === 'lemonade_stand')!;
    const fs = state.facilities.lemonade_stand;
    const initialMaxHp = fs.maxHp;

    // Move Boss away, place a base raider directly attacking lemonade_stand
    state.player.x = 200;
    state.player.y = 200;
    const raider = createRaiderEntity(state, 'punk_boy', def.x + 12, def.y + 8, null, 1);
    raider.targetFacilityId = 'lemonade_stand';
    raider.attackCooldown = 0;
    state.raiders = [raider];

    for (let i = 0; i < 60; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    // Took structural damage but still standing
    expect(fs.hp).toBeLessThan(initialMaxHp);
    expect(fs.damaged).toBe(false);

    // Repel raider before facility breaks -> after underAttackTimer expires, facility auto-repairs
    const hpAfterHit = fs.hp;
    state.raiders = [];
    for (let i = 0; i < 420; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }
    expect(fs.damaged).toBe(false);
    expect(fs.hp).toBeGreaterThan(hpAfterHit);
  });

  it('Facility breaks at 0 HP, pauses production, persists damaged state, and Boss repairs it at 35% cost', async () => {
    const {
      createRaiderEntity,
      getFacilityRepairCost,
      hydrateStateFromSave,
      serializeStateToSave,
    } = await import('./state');
    const state = createInitialState();
    state.hqLevel = 2;
    state.primitive.chapter = 4;
    state.primitive.tutorialStep = 7;
    state.facilities.lemonade_stand.built = true;
    const def = state.stage.facilities.find((f) => f.id === 'lemonade_stand')!;
    const fs = state.facilities.lemonade_stand;
    fs.hp = 8;

    state.player.x = 200;
    state.player.y = 200;
    const raider = createRaiderEntity(state, 'elite_thug', def.x + 10, def.y + 8, null, 1.2);
    raider.targetFacilityId = 'lemonade_stand';
    raider.attackCooldown = 0;
    state.raiders = [raider];

    for (let i = 0; i < 30; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    expect(fs.damaged).toBe(true);
    expect(fs.hp).toBe(0);
    expect(raider.fleeing).toBe(true);

    // Verify save/load preserves damaged state
    const reloaded = hydrateStateFromSave(serializeStateToSave(state));
    expect(reloaded.facilities.lemonade_stand.damaged).toBe(true);
    expect(reloaded.facilities.lemonade_stand.hp).toBe(0);

    // Boss stands on repair pad and pays 35% repair cost
    const repairCost = getFacilityRepairCost(def);
    reloaded.inventory.wood = 500;
    reloaded.inventory.stone = 200;
    reloaded.inventory.cash = 5000;
    reloaded.player.x = def.padX;
    reloaded.player.y = def.padY;
    reloaded.raiders = [];
    reloaded.rivalCamps = [];
    reloaded.nodes = [];
    reloaded.obstacles = [];

    for (let i = 0; i < 600; i++) {
      updateSimulation(reloaded, { x: 0, y: 0 }, 1 / 60);
      if (!reloaded.facilities.lemonade_stand.damaged) break;
    }

    expect(reloaded.facilities.lemonade_stand.damaged).toBe(false);
    expect(reloaded.facilities.lemonade_stand.hp).toBe(reloaded.facilities.lemonade_stand.maxHp);
    if (repairCost.wood) {
      expect(reloaded.inventory.wood).toBe(500 - repairCost.wood);
    }
  });

  it('Player knockdown from cold or combat applies a modest 12% resource penalty with safe floors', async () => {
    const { updatePlayerSurvival } = await import('./survival');
    const state = createInitialState();
    state.inventory.wood = 100;
    state.inventory.cash = 1000;
    state.player.x = 1850;
    state.player.y = 1400;
    state.player.warmth = 0;
    state.player.hp = 1;

    const res = updatePlayerSurvival(state, 1.0);
    expect(res.fainted).toBe(true);
    expect(res.faintCause).toBe('cold');
    expect(res.droppedCount).toBe(12);
    expect(res.droppedCash).toBe(120);
    expect(state.inventory.wood).toBe(88);
    expect(state.inventory.cash).toBe(880);
    expect(state.player.hp).toBeGreaterThan(0);
    expect(state.player.warmth).toBe(85);
  });
});
