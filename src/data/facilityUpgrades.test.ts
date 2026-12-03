import { describe, expect, it } from 'vitest';
import manifestRaw from '../../public/assets/sprites/manifest.json';
import {
  getFacilityEraUpgradeCost,
  getFacilityEvolvedName,
  getFacilityEvolvedShortName,
  getFacilityEvolvedSpriteId,
  getFacilityTierStats,
} from './facilityUpgrades';
import { STAGE1_FACILITIES } from './stages/stage1_snowlot';
import type { EraLevel } from './stages/types';
import { getTechsByEra } from './techTree';
import { getFacilityWorldPos } from '../sim/facilityPos';
import { createDefaultSaveV2 } from '../core/save';
import { spawnRescuedSurvivorWorker } from '../sim/state';
import {
  canUpgradeFacilityEra,
  createInitialState,
  getCrewRoleBonuses,
  getEraRequirements,
  hydrateStateFromSave,
  isHqUpgradeReadyToShow,
  serializeStateToSave,
  setCrewAssignment,
  upgradeFacilityEra,
} from '../sim/state';
import { getEffectiveMaxHp } from '../sim/survival';
import { pickBuiltFacilityAtWorld } from '../ui/inspectCard';

describe('Facility Era Upgrades, Roles & Coordinates (PR 1)', () => {
  it('evolves all 32 facilities through Era 6 with valid manifest sprites', () => {
    const manifestIds = new Set(Object.keys((manifestRaw as { sprites: Record<string, unknown> }).sprites));

    expect(STAGE1_FACILITIES).toHaveLength(32);
    for (const def of STAGE1_FACILITIES) {
      for (let t = def.unlockHqLevel; t <= 6; t++) {
        const tier = t as EraLevel;
        const name = getFacilityEvolvedName(def, tier);
        const shortName = getFacilityEvolvedShortName(def, tier);
        const spriteId = getFacilityEvolvedSpriteId(def, tier);
        expect(name.length).toBeGreaterThan(0);
        expect(shortName.length).toBeGreaterThan(0);
        expect(manifestIds.has(spriteId)).toBe(true);
      }
      if (def.unlockHqLevel < 6) {
        expect(getFacilityEvolvedName(def, 6)).not.toBe(def.name);
      }
    }
  });

  it('scales stats monotonically, adds Era 3/4 secondary outputs, and applies operator boosts', () => {
    const shop = STAGE1_FACILITIES.find((f) => f.id === 'lemonade_stand')!;
    const s2 = getFacilityTierStats(shop, 2, false);
    const s6 = getFacilityTierStats(shop, 6, false);
    const s6Op = getFacilityTierStats(shop, 6, true);
    expect(s6.maxHp).toBeGreaterThan(s2.maxHp);
    expect(s6.cashPerCycle).toBeGreaterThan(s2.cashPerCycle);
    expect(s6Op.operatorCycleMult).toBeCloseTo(1.45, 5);

    const quarry = STAGE1_FACILITIES.find((f) => f.id === 'stone_quarry')!;
    expect(getFacilityTierStats(quarry, 1).scrapPerCycle).toBe(0);
    expect(getFacilityTierStats(quarry, 3).scrapPerCycle).toBeGreaterThan(0);

    const lodge = STAGE1_FACILITIES.find((f) => f.id === 'hunter_lodge')!;
    expect(getFacilityTierStats(lodge, 2).secondaryCashPerCycle).toBe(0);
    expect(getFacilityTierStats(lodge, 4).secondaryCashPerCycle).toBeGreaterThan(0);

    const tower = STAGE1_FACILITIES.find((f) => f.id === 'watch_tower')!;
    const tBase = getFacilityTierStats(tower, 4, false);
    const tOp = getFacilityTierStats(tower, 4, true);
    expect(tOp.damage).toBeGreaterThan(tBase.damage);
    expect(tOp.cycleTime).toBeLessThan(tBase.cycleTime);
  });

  it('validates upgrade gates, deducts resources, updates eraTier/maxHp, and round-trips saves', () => {
    const state = createInitialState();
    state.facilities.branch_camp.built = true;

    // Locked in Era 1 because nextTier is 2 > hqLevel 1
    expect(canUpgradeFacilityEra(state, 'branch_camp').lockedByEra).toBe(true);
    expect(upgradeFacilityEra(state, 'branch_camp')).toBe(false);

    // Advance to Era 2 with exact upgrade cost
    state.hqLevel = 2;
    const cost = getFacilityEraUpgradeCost(
      STAGE1_FACILITIES.find((f) => f.id === 'branch_camp')!,
      2
    );
    state.inventory.wood = (cost.wood ?? 0) + 10;
    state.inventory.stone = (cost.stone ?? 0) + 5;
    state.inventory.cash = (cost.cash ?? 0) + 50;
    const prevMaxHp = state.facilities.branch_camp.maxHp;

    expect(canUpgradeFacilityEra(state, 'branch_camp').ok).toBe(true);
    expect(upgradeFacilityEra(state, 'branch_camp')).toBe(true);
    expect(state.facilities.branch_camp.eraTier).toBe(2);
    expect(state.facilities.branch_camp.maxHp).toBeGreaterThan(prevMaxHp);
    expect(state.inventory.wood).toBe(10);
    expect(state.inventory.stone).toBe(5);
    expect(state.inventory.cash).toBe(50);

    // Save/load preserves eraTier; legacy save without eraTier defaults to unlockHqLevel
    const saved = serializeStateToSave(state);
    expect(saved.facilities.branch_camp.eraTier).toBe(2);
    const reloaded = hydrateStateFromSave(saved);
    expect(reloaded.facilities.branch_camp.eraTier).toBe(2);

    const legacySave = createDefaultSaveV2();
    legacySave.hqLevel = 3;
    legacySave.facilities.branch_camp = {
      built: true,
      paid: { wood: 16 },
      pendingCash: 0,
      pendingWood: 0,
    };
    const legacyRestored = hydrateStateFromSave(legacySave);
    expect(legacyRestored.facilities.branch_camp.eraTier).toBe(1);
  });

  it('enforces Era 2..5 progression milestones before showing HQ era upgrade', () => {
    const state = createInitialState();
    for (const era of [2, 3, 4, 5] as const) {
      state.hqLevel = era;
      state.grid.unlockedSectorIds = [];
      for (const f of state.stage.facilities) {
        state.facilities[f.id].built = false;
      }
      state.unlockedTechIds = [];
      expect(isHqUpgradeReadyToShow(state)).toBe(false);

      const req = getEraRequirements(state);
      state.grid.unlockedSectorIds = state.grid.sectors
        .slice(0, req.requiredSectors)
        .map((s) => s.id);
      for (const f of state.stage.facilities.slice(0, req.requiredUpgradedFacilities)) {
        state.facilities[f.id].built = true;
        state.facilities[f.id].eraTier = era;
      }
      state.unlockedTechIds = getTechsByEra(era)
        .slice(0, req.requiredEraTechs)
        .map((t) => t.id);

      expect(getEraRequirements(state).allMet).toBe(true);
      expect(isHqUpgradeReadyToShow(state)).toBe(true);
    }
  });

  it('applies gather/defend role bonuses, enforces single operator per facility, and resolves dynamic positions & tap picking', () => {
    expect(getCrewRoleBonuses({ kind: 'gather' }).harvestSpeedMult).toBeCloseTo(1.35, 5);
    expect(getCrewRoleBonuses({ kind: 'gather' }).harvestYieldMult).toBeCloseTo(1.25, 5);
    expect(getCrewRoleBonuses({ kind: 'defend' }).attackDamageMult).toBeCloseTo(1.45, 5);
    expect(getCrewRoleBonuses({ kind: 'defend' }).maxHpMult).toBeCloseTo(1.35, 5);

    const state = createInitialState();
    state.hqLevel = 2;
    for (const surv of state.primitive.survivors) {
      surv.rescued = true;
      spawnRescuedSurvivorWorker(state, surv);
    }
    state.facilities.lemonade_stand.built = true;

    const baseHp = getEffectiveMaxHp(state);
    expect(setCrewAssignment(state, state.henchmen[0].id, { kind: 'defend' })).toBe(true);
    expect(getEffectiveMaxHp(state)).toBeGreaterThan(baseHp);
    expect(state.player.maxHp).toBe(getEffectiveMaxHp(state));

    // Only 1 operator per facility: assigning 2nd releases the 1st back to gather
    expect(
      setCrewAssignment(state, state.henchmen[1].id, { kind: 'operate', facilityId: 'lemonade_stand' })
    ).toBe(true);
    expect(
      setCrewAssignment(state, state.henchmen[2].id, { kind: 'operate', facilityId: 'lemonade_stand' })
    ).toBe(true);
    expect(state.henchmen[1].assignment).toEqual({ kind: 'gather' });
    expect(state.henchmen[2].assignment).toEqual({ kind: 'operate', facilityId: 'lemonade_stand' });

    // Custom placement (dtx/dty) resolves accurately in getFacilityWorldPos and pickBuiltFacilityAtWorld
    const shopDef = STAGE1_FACILITIES.find((f) => f.id === 'lemonade_stand')!;
    const staticPos = getFacilityWorldPos(state, shopDef);
    expect(staticPos.x).toBe(shopDef.x);
    expect(pickBuiltFacilityAtWorld(state, staticPos.x, staticPos.y - 6)).toBe('lemonade_stand');

    state.grid.customPlacements.lemonade_stand = {
      facilityId: 'lemonade_stand',
      tx: state.grid.origin.hqTileX + 5,
      ty: state.grid.origin.hqTileY - 2,
      dtx: 5,
      dty: -2,
      w: 2,
      h: 2,
    };
    const movedPos = getFacilityWorldPos(state, shopDef);
    expect(movedPos.x).not.toBe(shopDef.x);
    expect(pickBuiltFacilityAtWorld(state, movedPos.x, movedPos.y - 4)).toBe('lemonade_stand');
    expect(pickBuiltFacilityAtWorld(state, shopDef.x, shopDef.y)).toBeNull();
  });
});
