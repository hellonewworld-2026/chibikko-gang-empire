import { getItemDef, type ItemCostMap, type ItemId } from '../data/items';
import { getTechDef, TECH_TREE, type TechId } from '../data/techTree';
import { COLD_GEARS, type ColdGearId, type EraLevel, type ToolTier } from '../data/tools';
import { consumeItem, getTotalItemCount } from './stack';
import type { GameState } from './types';

export interface TechDerivedBonuses {
  toolTier: ToolTier;
  coldGear: ColdGearId;
  coldResistBonus: number;
  warmRadiusBonus: number;
  campfireHealMult: number;
  combatDamageMult: number;
  crewSpeedMult: number;
  crewCarryBonus: number;
  playerCarryBonus: number;
  shopIncomeMult: number;
  customerSpawnMult: number;
  maxHpBonus: number;
  damageReductionBonus: number;
  harvestSpeedMult: number;
  harvestYieldMult: number;
  autoGeneratorSpeedMult: number;
  globalAllBonusMult: number;
}

const COLD_GEAR_ORDER: Record<ColdGearId, number> = {
  none: 0,
  warm_scarf: 1,
  thermal_suit: 2,
  energy_shield: 3,
};

export function computeTechBonuses(unlockedTechIds: readonly TechId[]): TechDerivedBonuses {
  const result: TechDerivedBonuses = {
    toolTier: 1,
    coldGear: 'none',
    coldResistBonus: 0,
    warmRadiusBonus: 0,
    campfireHealMult: 1,
    combatDamageMult: 1,
    crewSpeedMult: 1,
    crewCarryBonus: 0,
    playerCarryBonus: 0,
    shopIncomeMult: 1,
    customerSpawnMult: 1,
    maxHpBonus: 0,
    damageReductionBonus: 0,
    harvestSpeedMult: 1,
    harvestYieldMult: 1,
    autoGeneratorSpeedMult: 1,
    globalAllBonusMult: 1,
  };

  for (const techId of unlockedTechIds) {
    const def = getTechDef(techId);
    if (!def) continue;
    const fx = def.effects;

    if (fx.unlockedToolTier && fx.unlockedToolTier > result.toolTier) {
      result.toolTier = fx.unlockedToolTier;
    }
    if (fx.grantsColdGear && COLD_GEAR_ORDER[fx.grantsColdGear] > COLD_GEAR_ORDER[result.coldGear]) {
      result.coldGear = fx.grantsColdGear;
    }
    if (fx.coldResistBonus) result.coldResistBonus += fx.coldResistBonus;
    if (fx.warmRadiusBonus) result.warmRadiusBonus += fx.warmRadiusBonus;
    if (fx.campfireHealMult) result.campfireHealMult *= fx.campfireHealMult;
    if (fx.combatDamageMult) result.combatDamageMult *= fx.combatDamageMult;
    if (fx.crewSpeedMult) result.crewSpeedMult *= fx.crewSpeedMult;
    if (fx.crewCarryBonus) result.crewCarryBonus += fx.crewCarryBonus;
    if (fx.playerCarryBonus) result.playerCarryBonus += fx.playerCarryBonus;
    if (fx.shopIncomeMult) result.shopIncomeMult *= fx.shopIncomeMult;
    if (fx.customerSpawnMult) result.customerSpawnMult *= fx.customerSpawnMult;
    if (fx.maxHpBonus) result.maxHpBonus += fx.maxHpBonus;
    if (fx.damageReductionBonus) result.damageReductionBonus += fx.damageReductionBonus;
    if (fx.harvestSpeedMult) result.harvestSpeedMult *= fx.harvestSpeedMult;
    if (fx.harvestYieldMult) result.harvestYieldMult *= fx.harvestYieldMult;
    if (fx.autoGeneratorSpeedMult) result.autoGeneratorSpeedMult *= fx.autoGeneratorSpeedMult;
    if (fx.globalAllBonusMult) result.globalAllBonusMult *= fx.globalAllBonusMult;
  }

  const gear = COLD_GEARS[result.coldGear];
  result.maxHpBonus += gear.maxHpBonus;
  result.damageReductionBonus += gear.damageReduction;

  return result;
}

export function getUnlockedToolTier(unlockedTechIds: readonly TechId[]): ToolTier {
  return computeTechBonuses(unlockedTechIds).toolTier;
}

export function getEffectiveTechCost(techId: TechId, techCostMult = 1): ItemCostMap {
  const def = getTechDef(techId);
  const clampedMult = Math.max(0.25, techCostMult);
  const out: ItemCostMap = {};
  for (const [k, v] of Object.entries(def.cost)) {
    if (typeof v === 'number' && v > 0) {
      out[k as ItemId] = Math.max(1, Math.round(v * clampedMult));
    }
  }
  return out;
}

export function canUnlockTech(
  techId: TechId,
  hqLevel: EraLevel,
  unlockedTechIds: readonly TechId[],
  inventory: Readonly<GameState['inventory']>,
  carriedStack: readonly GameState['player']['carriedStack'][number][],
  techCostMult = 1
): { ok: boolean; reason?: string } {
  if (unlockedTechIds.includes(techId)) {
    return { ok: false, reason: '研究済み' };
  }
  const def = getTechDef(techId);
  if (hqLevel < def.requiredEra) {
    return { ok: false, reason: `Era ${def.requiredEra} 必要` };
  }
  for (const prereq of def.prerequisiteTechIds) {
    if (!unlockedTechIds.includes(prereq)) {
      return { ok: false, reason: `前提: ${getTechDef(prereq).name}` };
    }
  }
  const effectiveCost = getEffectiveTechCost(techId, techCostMult);
  for (const [key, req] of Object.entries(effectiveCost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    const itemId = key as ItemId;
    const have = getTotalItemCount(inventory, carriedStack, itemId);
    if (have < req) {
      return { ok: false, reason: `${getItemDef(itemId).icon}${req} 不足` };
    }
  }
  return { ok: true };
}

export function purchaseTech(
  state: GameState,
  techId: TechId,
  techCostMult = 1
): boolean {
  const check = canUnlockTech(
    techId,
    state.hqLevel,
    state.unlockedTechIds,
    state.inventory,
    state.player.carriedStack,
    techCostMult
  );
  if (!check.ok) return false;

  const effectiveCost = getEffectiveTechCost(techId, techCostMult);
  for (const [key, req] of Object.entries(effectiveCost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    consumeItem(state.player.carriedStack, state.inventory, key as ItemId, req);
  }

  state.unlockedTechIds.push(techId);
  const def = getTechDef(techId);
  state.empire.scores.science += def.scienceScore;
  state.groundCacheDirty = true;
  return true;
}

export function hasAffordableTech(state: GameState, techCostMult = 1): boolean {
  return TECH_TREE.some(
    (tech) =>
      canUnlockTech(
        tech.id,
        state.hqLevel,
        state.unlockedTechIds,
        state.inventory,
        state.player.carriedStack,
        techCostMult
      ).ok
  );
}
