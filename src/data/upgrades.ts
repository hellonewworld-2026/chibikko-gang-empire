import type { ItemCostMap } from './items';
import type { EraLevel, FacilityId } from './stages/types';
import type { TechId } from './techTree';

export const UPGRADE_KEYS = ['speed', 'carry', 'power', 'income'] as const;
export type UpgradeKey = (typeof UPGRADE_KEYS)[number];

export type UpgradeLevels = Record<UpgradeKey, number>;

export interface UpgradeTierGate {
  readonly cost: ItemCostMap;
  readonly minEra: EraLevel;
  readonly minBonfireLevel?: number;
  readonly requiredFacility?: FacilityId;
  readonly requiredTech?: TechId;
  readonly lockLabel: string;
}

export interface UpgradeDef {
  readonly key: UpgradeKey;
  readonly name: string;
  readonly icon: string;
  readonly desc: string;
  readonly maxLevel: number;
  readonly baseCost: number;
  readonly costMult: number;
  /** Era 2+ only flag (e.g. trade income charisma) */
  readonly minEraOverall: EraLevel;
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    key: 'speed',
    name: '革のわらじ＆俊足鍛錬',
    icon: '🥾',
    desc: 'ボス＆仲間の移動スピードUP',
    maxLevel: 6,
    baseCost: 35,
    costMult: 1.9,
    minEraOverall: 1,
  },
  {
    key: 'carry',
    name: '編みカゴ＆大型背負子',
    icon: '🎒',
    desc: '背負える資材の最大量UP (+6)',
    maxLevel: 6,
    baseCost: 32,
    costMult: 1.85,
    minEraOverall: 1,
  },
  {
    key: 'power',
    name: '石斧の鍛錬＆豪腕強化',
    icon: '🪓',
    desc: '採集スピード＆戦闘攻撃力UP',
    maxLevel: 6,
    baseCost: 42,
    costMult: 1.95,
    minEraOverall: 1,
  },
  {
    key: 'income',
    name: '交易のカリスマ',
    icon: '🪙',
    desc: 'Era 2 解禁：交易・全施設の売上 +20%',
    maxLevel: 6,
    baseCost: 60,
    costMult: 2.0,
    minEraOverall: 2,
  },
];

export const UPGRADE_MAP: Readonly<Record<UpgradeKey, UpgradeDef>> = {
  speed: UPGRADES[0],
  carry: UPGRADES[1],
  power: UPGRADES[2],
  income: UPGRADES[3],
};

/**
 * Systematic per-level boss upgrade gates & material costs.
 * Prevents trivial early power-up: every level requires matching era facilities,
 * bonfire level, or tech research + authentic era resources!
 */
export const SYSTEMATIC_UPGRADE_TIERS: readonly UpgradeTierGate[] = [
  // Lv 0 -> 1 (Mid Era 1)
  {
    cost: { wood: 38, stone: 22 },
    minEra: 1,
    minBonfireLevel: 2,
    requiredFacility: 'stone_workshop',
    lockLabel: '石器工房の建設＆焚き火Lv.2が必要',
  },
  // Lv 1 -> 2 (Mid-Late Era 1)
  {
    cost: { wood: 80, stone: 48, fur: 18 },
    minEra: 1,
    minBonfireLevel: 3,
    requiredTech: 'stone_tools',
    lockLabel: '焚き火Lv.3＆「打製石器」研究が必要',
  },
  // Lv 2 -> 3 (Late Era 1)
  {
    cost: { wood: 145, stone: 92, fur: 40, meat: 36 },
    minEra: 1,
    minBonfireLevel: 4,
    requiredFacility: 'tannery',
    lockLabel: '焚き火Lv.4＆毛皮なめし場が必要',
  },
  // Lv 3 -> 4 (Era 2)
  {
    cost: { wood: 190, scrap: 26, cash: 180 },
    minEra: 2,
    lockLabel: 'Era 2「交易・鉄工時代」到達が必要',
  },
  // Lv 4 -> 5 (Era 3)
  {
    cost: { scrap: 58, cash: 480 },
    minEra: 3,
    lockLabel: 'Era 3「レンガ・蒸気産業時代」到達が必要',
  },
  // Lv 5 -> 6 (Era 5)
  {
    cost: { scrap: 95, ice: 35, cash: 1200 },
    minEra: 5,
    lockLabel: 'Era 5「ハイテク・電脳時代」到達が必要',
  },
];

export function getSystematicUpgradeTier(key: UpgradeKey, currentLevel: number): UpgradeTierGate {
  const base = SYSTEMATIC_UPGRADE_TIERS[Math.min(SYSTEMATIC_UPGRADE_TIERS.length - 1, Math.max(0, currentLevel))];
  if (key === 'income') {
    const cashCost = Math.round(65 * Math.pow(2.0, currentLevel));
    return {
      cost: { cash: cashCost, ...(currentLevel >= 2 ? { scrap: 15 * currentLevel } : {}) },
      minEra: Math.max(2, base.minEra) as EraLevel,
      lockLabel: `Era ${Math.max(2, base.minEra)} 交易解禁が必要`,
    };
  }
  return base;
}

export const UPGRADE_FORMULAS = {
  basePlayerSpeed: 215,
  playerSpeedPerLevel: 18,
  baseHenchmanSpeed: 145,
  henchmanSpeedPerLevel: 13,
  baseMaxCarry: 12,
  carryPerLevel: 6,
  baseHarvestPower: 1,
  harvestPowerPerLevel: 0.48,
  basePlayerAttackDamage: 14,
  playerAttackDamagePerLevel: 7,
  baseAttackCooldown: 0.44,
  attackCooldownStep: 0.028,
  minAttackCooldown: 0.24,
  baseHarvestCooldown: 0.42,
  harvestCooldownStep: 0.03,
  minHarvestCooldown: 0.22,
  baseBodyguardDamage: 24,
  bodyguardDamagePerLevel: 5,
  incomeBonusPerLevel: 0.2,
  goldVaultIncomeBonus: 0.3,
} as const;

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return Math.round(def.baseCost * Math.pow(def.costMult, currentLevel));
}

export function createDefaultUpgrades(): UpgradeLevels {
  return { speed: 0, carry: 0, power: 0, income: 0 };
}

export function getUpgradeDef(key: UpgradeKey): UpgradeDef {
  return UPGRADE_MAP[key];
}

export function getBasePlayerSpeed(speedLevel: number): number {
  return UPGRADE_FORMULAS.basePlayerSpeed + speedLevel * UPGRADE_FORMULAS.playerSpeedPerLevel;
}

export function getBaseHenchmanSpeed(speedLevel: number): number {
  return UPGRADE_FORMULAS.baseHenchmanSpeed + speedLevel * UPGRADE_FORMULAS.henchmanSpeedPerLevel;
}

export function getBaseMaxCarry(carryLevel: number): number {
  return UPGRADE_FORMULAS.baseMaxCarry + carryLevel * UPGRADE_FORMULAS.carryPerLevel;
}

export function getBaseHarvestPower(powerLevel: number): number {
  return UPGRADE_FORMULAS.baseHarvestPower + powerLevel * UPGRADE_FORMULAS.harvestPowerPerLevel;
}

export function getBasePlayerAttackDamage(powerLevel: number): number {
  return Math.round(
    UPGRADE_FORMULAS.basePlayerAttackDamage + powerLevel * UPGRADE_FORMULAS.playerAttackDamagePerLevel
  );
}

export function getBasePlayerAttackCooldown(powerLevel: number): number {
  return Math.max(
    UPGRADE_FORMULAS.minAttackCooldown,
    UPGRADE_FORMULAS.baseAttackCooldown - powerLevel * UPGRADE_FORMULAS.attackCooldownStep
  );
}

export function getBaseHarvestCooldown(powerLevel: number): number {
  return Math.max(
    UPGRADE_FORMULAS.minHarvestCooldown,
    UPGRADE_FORMULAS.baseHarvestCooldown - powerLevel * UPGRADE_FORMULAS.harvestCooldownStep
  );
}

export function getBaseBodyguardDamage(powerLevel: number): number {
  return UPGRADE_FORMULAS.baseBodyguardDamage + powerLevel * UPGRADE_FORMULAS.bodyguardDamagePerLevel;
}

export function getBaseIncomeMultiplier(incomeLevel: number, hasGoldVault: boolean): number {
  return (
    1 +
    incomeLevel * UPGRADE_FORMULAS.incomeBonusPerLevel +
    (hasGoldVault ? UPGRADE_FORMULAS.goldVaultIncomeBonus : 0)
  );
}
