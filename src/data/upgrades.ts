export const UPGRADE_KEYS = ['speed', 'carry', 'power', 'income'] as const;
export type UpgradeKey = (typeof UPGRADE_KEYS)[number];

export type UpgradeLevels = Record<UpgradeKey, number>;

export interface UpgradeDef {
  readonly key: UpgradeKey;
  readonly name: string;
  readonly icon: string;
  readonly desc: string;
  readonly maxLevel: number;
  readonly baseCost: number;
  readonly costMult: number;
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    key: 'speed',
    name: 'ダッシュスニーカー',
    icon: '👟',
    desc: 'ボス＆子分の移動スピードUP',
    maxLevel: 6,
    baseCost: 22,
    costMult: 1.75,
  },
  {
    key: 'carry',
    name: 'デカ盛りリュック',
    icon: '🎒',
    desc: '背負える資材の最大量UP (+6)',
    maxLevel: 6,
    baseCost: 20,
    costMult: 1.7,
  },
  {
    key: 'power',
    name: '特製バット強化',
    icon: '🏏',
    desc: '採集スピード＆ライバル攻撃力UP',
    maxLevel: 6,
    baseCost: 28,
    costMult: 1.8,
  },
  {
    key: 'income',
    name: 'ボスのカリスマ',
    icon: '🕶️',
    desc: '全施設の売上キャッシュ +20%',
    maxLevel: 6,
    baseCost: 40,
    costMult: 1.85,
  },
];

export const UPGRADE_MAP: Readonly<Record<UpgradeKey, UpgradeDef>> = {
  speed: UPGRADES[0],
  carry: UPGRADES[1],
  power: UPGRADES[2],
  income: UPGRADES[3],
};

export const UPGRADE_FORMULAS = {
  basePlayerSpeed: 215,
  playerSpeedPerLevel: 22,
  baseHenchmanSpeed: 155,
  henchmanSpeedPerLevel: 15,
  baseMaxCarry: 14,
  carryPerLevel: 6,
  baseHarvestPower: 1,
  harvestPowerPerLevel: 0.55,
  basePlayerAttackDamage: 14,
  playerAttackDamagePerLevel: 7,
  baseAttackCooldown: 0.44,
  attackCooldownStep: 0.03,
  minAttackCooldown: 0.24,
  baseHarvestCooldown: 0.42,
  harvestCooldownStep: 0.032,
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
