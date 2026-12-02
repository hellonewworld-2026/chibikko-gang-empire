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

  it('Rescued worker automatically stokes Era 1 bonfire when fuel < 72% and wood is in storage', () => {
    const state = createInitialState();
    state.primitive.tutorialStep = 3;
    state.primitive.bonfireFuel = 40;
    state.inventory.wood = 10;
    // Move player away from bonfire so only the worker can stoke
    state.player.x = 700;
    state.player.y = 700;

    const surv = state.primitive.survivors[0];
    surv.rescued = true;
    spawnRescuedSurvivorWorker(state, surv);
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

  it('Rescued worker automatically completes a started facility pad using stored materials', () => {
    const state = createInitialState();
    state.primitive.tutorialStep = 3;
    state.primitive.bonfireFuel = 95;
    state.inventory.wood = 30;
    state.player.x = 700;
    state.player.y = 700;

    // Player started paying toward straw_tent_1 (cost: 8 wood)
    state.facilities.straw_tent_1.paid = { wood: 1 };

    const surv = state.primitive.survivors[0];
    surv.rescued = true;
    spawnRescuedSurvivorWorker(state, surv);
    const tentDef = state.stage.facilities.find((f) => f.id === 'straw_tent_1')!;
    state.henchmen[0].x = tentDef.padX + 12;
    state.henchmen[0].y = tentDef.padY + 12;

    for (let i = 0; i < 240; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60);
    }

    expect(state.facilities.straw_tent_1.built).toBe(true);
    expect(state.inventory.wood).toBe(23);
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

  it('Era 6 Crown Monument pad completion triggers onVictory instead of incrementing past Era 6', () => {
    const state = createInitialState();
    state.hqLevel = 6;
    state.inventory.cash = 999999;
    state.inventory.wood = 9999;
    state.inventory.scrap = 9999;
    state.inventory.ice = 9999;
    state.player.x = state.stage.hqPadX;
    state.player.y = state.stage.hqPadY;

    let victoryCalls = 0;
    for (let i = 0; i < 600; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 1 / 60, {
        onVictory: () => {
          victoryCalls += 1;
        },
      });
      if (state.victoryShown) break;
    }

    expect(state.hqLevel).toBe(6);
    expect(state.victoryShown).toBe(true);
    expect(victoryCalls).toBe(1);
  });
});
