import { describe, expect, it } from 'vitest';
import { getStage1FacilityDef } from '../data/stages/stage1_snowlot';
import { sanitizeSaveV2 } from '../core/save';
import {
  computeEffectiveTowerStats,
  getTowerBranchSpec,
  TOWER_BRANCHES,
  TOWER_FACILITY_IDS,
} from '../data/towers';
import { getFacilityTierStats } from '../data/facilityUpgrades';
import { getFacilityWorldPos } from './facilityPos';
import { TILE_SIZE, worldToTile } from './grid';
import {
  createInitialState,
  createRaiderEntity,
  hydrateStateFromSave,
  relocateFacility,
  serializeStateToSave,
  spawnHenchmanForFacility,
  upgradeFacilityEra,
  upgradeTowerBranch,
} from './state';
import { updateSimulation } from './world';

describe('Defense Tower 3-Branch Lv.1-3 Specialization', () => {
  it('supports rapid, frost, and sniper Lv.1-3 upgrades & branch switching across all 5 towers', () => {
    for (const towerId of TOWER_FACILITY_IDS) {
      const state = createInitialState();
      state.hqLevel = 6;
      state.inventory = {
        wood: 99999,
        stone: 99999,
        meat: 99999,
        fur: 99999,
        scrap: 99999,
        ice: 99999,
        cash: 99999999,
      };
      const def = getStage1FacilityDef(towerId)!;
      state.facilities[towerId].built = true;

      for (const branch of TOWER_BRANCHES) {
        expect(upgradeTowerBranch(state, towerId, branch)).toBe(true);
        expect(state.facilities[towerId].towerBranch).toBe(branch);
      }
      // Level up current branch to Lv.2 & Lv.3
      const curBranch = state.facilities[towerId].towerBranch!;
      expect(upgradeTowerBranch(state, towerId, curBranch)).toBe(true);
      expect(state.facilities[towerId].towerLevel).toBe(2);
      expect(upgradeTowerBranch(state, towerId, curBranch)).toBe(true);
      expect(state.facilities[towerId].towerLevel).toBe(3);
      // Maxed Lv.3 returns false
      expect(upgradeTowerBranch(state, towerId, curBranch)).toBe(false);

      // Stacks multiplicatively with Era upgrades
      const baseTier = getFacilityTierStats(def, 6, false);
      const spec = getTowerBranchSpec('sniper', 3);
      const eff = computeEffectiveTowerStats(baseTier, 'sniper', 3);
      expect(eff.damage).toBe(Math.round(baseTier.damage * spec.damageMult));
      expect(eff.range).toBe(Math.round(baseTier.range * spec.rangeMult));
    }
  });

  it('fires frost splash projectiles that slow nearby raiders and reduce movement speed', () => {
    const state = createInitialState();
    state.hqLevel = 3;
    state.primitive.tutorialStep = 7;
    state.inventory = {
      wood: 5000,
      stone: 5000,
      meat: 500,
      fur: 500,
      scrap: 5000,
      ice: 500,
      cash: 500000,
    };
    const def = getStage1FacilityDef('watch_tower')!;
    const pos = getFacilityWorldPos(state, def);
    state.facilities.watch_tower.built = true;
    expect(upgradeFacilityEra(state, 'watch_tower')).toBe(true);
    expect(upgradeTowerBranch(state, 'watch_tower', 'frost')).toBe(true);
    expect(upgradeTowerBranch(state, 'watch_tower', 'frost')).toBe(true);

    const primary = createRaiderEntity(state, 'punk_boy', pos.x + 70, pos.y, null, 1);
    const nearby = createRaiderEntity(state, 'punk_boy', pos.x + 92, pos.y + 8, null, 1);
    primary.hp = 500;
    primary.maxHp = 500;
    nearby.hp = 500;
    nearby.maxHp = 500;
    state.raiders.push(primary, nearby);

    // Run ticks for turret to acquire, fire, and projectile to splash-hit
    for (let i = 0; i < 14; i++) {
      updateSimulation(state, { x: 0, y: 0 }, 0.04);
    }

    expect(nearby.slowTimer).toBeGreaterThan(0);
    expect(nearby.slowRatio).toBeCloseTo(0.48, 2);
    expect(nearby.hp).toBeLessThan(500);
  });
});

describe('Free Unlimited Facility Relocation', () => {
  it('validates freePlacementUnlocked & collisions, updates coords/cashPile/crew, and round-trips saves', () => {
    const state = createInitialState();
    const def = getStage1FacilityDef('branch_camp')!;
    state.facilities.branch_camp.built = true;
    state.facilities.henchman_1.built = true;
    spawnHenchmanForFacility(state, 'henchman_1', true);
    const worker = state.henchmen.find((h) => h.id === 'henchman_1')!;

    // Blocked before unlocking 3 sectors
    const earlyFail = relocateFacility(state, 'branch_camp', state.grid.origin.hqTileX + 2, state.grid.origin.hqTileY);
    expect(earlyFail.ok).toBe(false);

    // Unlock East & North & NorthEast sectors
    state.grid.unlockedSectorIds = ['sec_r1_e', 'sec_r1_n', 'sec_r1_ne'];
    state.grid.freePlacementUnlocked = true;

    // HQ center footprint is blocked
    const hqCollision = relocateFacility(
      state,
      'branch_camp',
      state.grid.origin.hqTileX - 1,
      state.grid.origin.hqTileY - 1
    );
    expect(hqCollision.ok).toBe(false);

    // Valid tile inside sec_r1_n
    const nSec = state.grid.sectors.find((s) => s.id === 'sec_r1_n')!;
    const targetTx = nSec.rect.tx;
    const targetTy = nSec.rect.ty;
    state.groundCacheDirty = false;

    const okRes = relocateFacility(state, 'branch_camp', targetTx, targetTy);
    expect(okRes.ok).toBe(true);
    expect(state.groundCacheDirty).toBe(true);
    expect(state.relocatingFacilityId).toBeNull();

    const movedPos = getFacilityWorldPos(state, def);
    const centerTile = worldToTile(state.grid.origin, movedPos.x, movedPos.y);
    expect(centerTile.tx).toBeGreaterThanOrEqual(targetTx);
    expect(state.facilities.branch_camp.cashPileX).toBe(movedPos.x + 52);

    // Also relocate henchman_1 post and verify worker home updates atomically
    const eastSec = state.grid.sectors.find((s) => s.id === 'sec_r1_e')!;
    const postRes = relocateFacility(state, 'henchman_1', eastSec.rect.tx, eastSec.rect.ty);
    expect(postRes.ok).toBe(true);
    const postPos = getFacilityWorldPos(state, getStage1FacilityDef('henchman_1')!);
    expect(worker.homeX).toBe(postPos.padX);
    expect(worker.homeY).toBe(postPos.padY);

    // Save & reload preserves relative custom placement & tower branch
    state.facilities.watch_tower.built = true;
    state.facilities.watch_tower.towerBranch = 'sniper';
    state.facilities.watch_tower.towerLevel = 2;
    const saved = sanitizeSaveV2(serializeStateToSave(state));
    const reloaded = hydrateStateFromSave(saved);
    expect(reloaded.grid.customPlacements.branch_camp?.dtx).toBe(targetTx - reloaded.grid.origin.hqTileX);
    expect(reloaded.grid.customPlacements.branch_camp?.dty).toBe(targetTy - reloaded.grid.origin.hqTileY);
    expect(Math.abs(getFacilityWorldPos(reloaded, def).x - movedPos.x)).toBeLessThan(TILE_SIZE * 0.01);
    expect(reloaded.facilities.watch_tower.towerBranch).toBe('sniper');
    expect(reloaded.facilities.watch_tower.towerLevel).toBe(2);
  });
});
