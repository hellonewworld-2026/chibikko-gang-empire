import { describe, expect, it, vi } from 'vitest';
import { getEraBossForEra } from '../data/eraBosses';
import { getStage1HqDef } from '../data/stages/stage1_snowlot';
import { sanitizeSaveV2 } from '../core/save';
import {
  onEraBossDefeated,
  onPlayerFaintDuringEraBoss,
  retryRetreatedEraBoss,
  triggerEraBossOrAdvance,
  updateEraBoss,
} from './eraBoss';
import { createInitialState, hydrateStateFromSave, serializeStateToSave, setCrewAssignment } from './state';
import { updatePlayerSurvival } from './survival';
import { updateSimulation } from './world';
import { applyCaravanChoice, startWorldEvent, updateWorldEvents } from './worldEvents';

describe('Era Boss progression & zero-loss retreat/retry', () => {
  it('advances Era 1 -> Era 2 directly without an Era Boss', () => {
    const state = createInitialState();
    expect(state.hqLevel).toBe(1);
    triggerEraBossOrAdvance(state);
    expect(state.hqLevel).toBe(2);
    expect(state.eraBoss.phase).toBe('idle');
  });

  it('triggers warning -> active boss for Era 2..6 and advances only on boss defeat', () => {
    for (const era of [2, 3, 4, 5, 6] as const) {
      const state = createInitialState();
      state.hqLevel = era;
      const bossDef = getEraBossForEra(era)!;
      expect(bossDef).not.toBeNull();

      let victoryCalled = false;
      const cb = {
        onVictory: () => {
          victoryCalled = true;
        },
      };

      triggerEraBossOrAdvance(state, cb);
      expect(state.hqLevel).toBe(era);
      expect(state.eraBoss.phase).toBe('warning');
      expect(state.eraBoss.bossId).toBe(bossDef.id);

      // Tick countdown into active boss spawn
      updateEraBoss(state, 10.2, cb);
      expect(state.eraBoss.phase).toBe('active');
      const bossEntity = state.raiders.find((r) => r.eraBossId === bossDef.id);
      expect(bossEntity).toBeDefined();
      expect(state.raiders.filter((r) => r.isEraBossEscort).length).toBe(bossDef.escortCount);

      // Defeating the boss grants reward & advances Era (or triggers Victory on Era 6)
      state.raiders = state.raiders.filter((r) => r.id !== bossEntity!.id);
      onEraBossDefeated(state, bossEntity!, cb);

      expect(state.eraBoss.phase).toBe('idle');
      if (era < 6) {
        expect(state.hqLevel).toBe(era + 1);
        expect(victoryCalled).toBe(false);
      } else {
        expect(state.hqLevel).toBe(6);
        expect(state.victoryShown).toBe(true);
        expect(victoryCalled).toBe(true);
      }
    }
  });

  it('triggers Era Boss when a develop_hq henchman finishes HQ delivery in Era 2+', () => {
    const state = createInitialState();
    state.hqLevel = 2;
    state.primitive.chapter = 4;
    state.primitive.tutorialStep = 7;
    state.primitive.bonfireLevel = 5;
    state.primitive.chieftainDefeated = true;
    // Satisfy Era 2 milestones
    state.grid.unlockedSectorIds = state.grid.sectors.slice(0, 13).map((s) => s.id);
    for (const fac of state.stage.facilities.slice(0, 3)) {
      state.facilities[fac.id].built = true;
      state.facilities[fac.id].eraTier = 2;
    }
    state.unlockedTechIds.push('iron_forging');

    // Add 1 crew assigned to develop_hq right beside HQ pad with 99% paid HQ cost
    state.facilities.straw_tent_1.built = true;
    state.primitive.survivors[0].rescued = true;
    state.henchmen.push({
      id: 'crew_hq',
      allyId: 'ally_pochi',
      name: '開発担当',
      role: 'hauler',
      assignment: { kind: 'develop_hq' },
      x: state.stage.hqPadX,
      y: state.stage.hqPadY,
      homeX: state.stage.hqX,
      homeY: state.stage.hqY + 64,
      vx: 0,
      vy: 0,
      facing: 1,
      facingVisual: 1,
      moveAngle: 0,
      walkPhase: 0,
      swingAnim: 0,
      capColor: '#facc15',
      carriedStack: [],
      maxCarry: 8,
      actionCooldown: 0,
      state: 'idle',
      targetNodeId: null,
      targetRaiderId: null,
    });
    setCrewAssignment(state, 'crew_hq', { kind: 'develop_hq' });

    const hq2Cost = getStage1HqDef(2).upgradeCost;
    state.hqPaid = {
      ...hq2Cost,
      wood: Math.max(0, (hq2Cost.wood ?? 1) - 1),
    };
    state.inventory.wood = 100;
    state.inventory.stone = 100;
    state.inventory.scrap = 100;
    state.inventory.cash = 1000;

    updateSimulation(state, { x: 0, y: 0 }, 0.05);
    expect(state.eraBoss.phase).toBe('warning');
    expect(state.hqLevel).toBe(2);
  });

  it('preserves zero material loss when fainting during active Era Boss and supports save/retry', () => {
    const state = createInitialState();
    state.hqLevel = 3;
    state.inventory.wood = 250;
    state.inventory.scrap = 88;
    state.inventory.cash = 4200;

    triggerEraBossOrAdvance(state);
    updateEraBoss(state, 10.5);
    expect(state.eraBoss.phase).toBe('active');

    state.player.hp = 0;
    const surv = updatePlayerSurvival(state, 0.016);
    expect(surv.fainted).toBe(true);
    expect(surv.droppedCount).toBe(0);
    expect(surv.droppedCash).toBe(0);
    expect(state.inventory.wood).toBe(250);
    expect(state.inventory.scrap).toBe(88);
    expect(state.inventory.cash).toBe(4200);

    onPlayerFaintDuringEraBoss(state);
    expect(state.eraBoss.phase).toBe('retreated');
    expect(state.raiders.some((r) => Boolean(r.eraBossId))).toBe(false);

    // Reloading save preserves retreated boss challenge on HQ pad
    const reloaded = hydrateStateFromSave(sanitizeSaveV2(serializeStateToSave(state)));
    expect(reloaded.eraBoss.phase).toBe('retreated');
    expect(retryRetreatedEraBoss(reloaded)).toBe(true);
    expect(reloaded.eraBoss.phase).toBe('warning');
  });
});

describe('Positive World Events (Caravan, Aurora Night, Thaw Hunt)', () => {
  it('keeps world events gated until tutorialStep >= 7 and mutually exclusive with blizzards', () => {
    const state = createInitialState();
    state.primitive.tutorialStep = 4;
    state.worldEvent.cooldown = 0;
    updateWorldEvents(state, 1.0);
    expect(state.worldEvent.activeId).toBeNull();

    state.primitive.tutorialStep = 7;
    state.blizzardActiveTimer = 10;
    updateWorldEvents(state, 1.0);
    expect(state.worldEvent.activeId).toBeNull();

    state.blizzardActiveTimer = 0;
    updateWorldEvents(state, 1.0);
    expect(state.worldEvent.activeId).not.toBeNull();
  });

  it('applies all 3 Trading Caravan choices cleanly and triggers interaction callback nearby', () => {
    const state = createInitialState();
    state.hqLevel = 3;
    const onCaravan = vi.fn();

    startWorldEvent(state, 'caravan');
    expect(state.worldEvent.activeId).toBe('caravan');
    state.player.x = state.worldEvent.caravanX;
    state.player.y = state.worldEvent.caravanY;
    updateWorldEvents(state, 0.05, { onCaravanInteract: onCaravan });
    expect(onCaravan).toHaveBeenCalledTimes(1);

    const prevCash = state.inventory.cash;
    expect(applyCaravanChoice(state, 'cash')).toBe(true);
    expect(state.inventory.cash).toBeGreaterThan(prevCash);
    expect(state.worldEvent.activeId).toBeNull();

    startWorldEvent(state, 'caravan');
    expect(applyCaravanChoice(state, 'prod_boost')).toBe(true);
    expect(state.worldEvent.prodBoostTimer).toBe(60);
    expect(state.worldEvent.prodBoostMult).toBe(1.8);
  });
});
