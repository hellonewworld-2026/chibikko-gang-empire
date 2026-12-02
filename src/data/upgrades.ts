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
  /** Minimum era where this upgrade becomes available */
  readonly minEraOverall: EraLevel;
}

export interface EraUnlockedAbilityDef {
  readonly era: EraLevel;
  readonly icon: string;
  readonly title: string;
  readonly summary: string;
}

/**
 * Distinct signature capabilities unlocked progressively as the empire advances through Eras 1..6.
 */
export const ERA_UNLOCKED_ABILITIES: Readonly<Record<EraLevel, EraUnlockedAbilityDef>> = {
  1: {
    era: 1,
    icon: '🔥',
    title: '無限所持＆砦オート基礎',
    summary: '資源は上限なしで即倉庫収納・仲間が自動薪くべ＆着工建設を補助',
  },
  2: {
    era: 2,
    icon: '🧲',
    title: '交易解禁＆広域アイテム吸引',
    summary: '銅貨交易＆市場解禁・アイテム回収マグネット範囲 +50%・帝国方針 Tier 1',
  },
  3: {
    era: 3,
    icon: '⚔️',
    title: '城塞なぎ払い採集＆攻撃',
    summary: 'ボスのひと振りで周囲の資源・敵にも同時ヒット（55%範囲ダメージ）',
  },
  4: {
    era: 4,
    icon: '🚂',
    title: '蒸気鉄道・遠隔キャッシュ輸送',
    summary: '8秒ごとに全店舗の売上50%を自動送金・Tier 3重機・帝国方針 Tier 2',
  },
  5: {
    era: 5,
    icon: '🤖',
    title: '全施設100%自動回収＆護衛ドローン',
    summary: '全施設の生産物を即座に倉庫直送＋自律ドローンが周囲の採集＆迎撃を援護',
  },
  6: {
    era: 6,
    icon: '👑',
    title: 'ネオ・オーバードライブ無双',
    summary: 'ボスタイム持続+50%＆2.5倍パワー・Tier 4プラズマ・帝国方針 Tier 3',
  },
};

export const UPGRADES: readonly UpgradeDef[] = [
  {
    key: 'speed',
    name: '俊足鍛錬＆移動機動力',
    icon: '🥾',
    desc: 'ボス＆仲間の移動スピードUP（時代ごとに上限解放）',
    maxLevel: 8,
    baseCost: 35,
    costMult: 1.9,
    minEraOverall: 1,
  },
  {
    key: 'carry',
    name: '収穫倍率＆砦オート効率',
    icon: '🧺',
    desc: '所持上限なし！採集の収穫量+18% ＆ 施設・仲間の自動生産速度+12%',
    maxLevel: 8,
    baseCost: 32,
    costMult: 1.85,
    minEraOverall: 1,
  },
  {
    key: 'power',
    name: '豪腕鍛錬＆武器熟練',
    icon: '🪓',
    desc: '採集スピード＆戦闘攻撃力UP（Era 3で範囲なぎ払い解禁）',
    maxLevel: 8,
    baseCost: 42,
    costMult: 1.95,
    minEraOverall: 1,
  },
  {
    key: 'income',
    name: '交易のカリスマ＆商業統率',
    icon: '🪙',
    desc: 'Era 2 古代解禁：交易市場・全施設の売上 +22%',
    maxLevel: 8,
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
 * Systematic per-level boss upgrade gates & material costs across Eras 1..6 (Lv 0 -> 8).
 * Every Era unlocks a new tier of power-ups with authentic era resources.
 */
export const SYSTEMATIC_UPGRADE_TIERS: readonly UpgradeTierGate[] = [
  // Lv 0 -> 1 (Mid Era 1 原始)
  {
    cost: { wood: 38, stone: 22 },
    minEra: 1,
    minBonfireLevel: 2,
    requiredFacility: 'stone_workshop',
    lockLabel: '石器工房の建設＆焚き火Lv.2が必要',
  },
  // Lv 1 -> 2 (Mid-Late Era 1 原始)
  {
    cost: { wood: 80, stone: 48, fur: 18 },
    minEra: 1,
    minBonfireLevel: 3,
    requiredTech: 'stone_tools',
    lockLabel: '焚き火Lv.3＆「打製石器」研究が必要',
  },
  // Lv 2 -> 3 (Late Era 1 原始)
  {
    cost: { wood: 145, stone: 92, fur: 40, meat: 36 },
    minEra: 1,
    minBonfireLevel: 4,
    requiredFacility: 'tannery',
    lockLabel: '焚き火Lv.4＆毛皮なめし場が必要',
  },
  // Lv 3 -> 4 (Era 2 古代)
  {
    cost: { wood: 260, scrap: 65, cash: 1100 },
    minEra: 2,
    lockLabel: 'Era 2「古代時代」到達が必要',
  },
  // Lv 4 -> 5 (Era 3 中世)
  {
    cost: { wood: 420, scrap: 110, cash: 3800 },
    minEra: 3,
    lockLabel: 'Era 3「中世時代」到達が必要',
  },
  // Lv 5 -> 6 (Era 4 近代)
  {
    cost: { scrap: 280, ice: 45, cash: 16000 },
    minEra: 4,
    lockLabel: 'Era 4「近代時代」到達が必要',
  },
  // Lv 6 -> 7 (Era 5 現代)
  {
    cost: { scrap: 680, ice: 320, cash: 55000 },
    minEra: 5,
    lockLabel: 'Era 5「現代時代」到達が必要',
  },
  // Lv 7 -> 8 (Era 6 近未来)
  {
    cost: { scrap: 1250, ice: 750, cash: 155000 },
    minEra: 6,
    lockLabel: 'Era 6「近未来時代」到達が必要',
  },
];

const INCOME_UPGRADE_TIERS: readonly UpgradeTierGate[] = [
  { cost: { cash: 350 }, minEra: 2, lockLabel: 'Era 2「古代時代」到達が必要' },
  { cost: { cash: 950, scrap: 30 }, minEra: 2, lockLabel: 'Era 2「古代時代」到達が必要' },
  { cost: { cash: 2600, scrap: 50 }, minEra: 3, lockLabel: 'Era 3「中世時代」到達が必要' },
  { cost: { cash: 6200, scrap: 95 }, minEra: 3, lockLabel: 'Era 3「中世時代」到達が必要' },
  { cost: { cash: 18000, scrap: 220 }, minEra: 4, lockLabel: 'Era 4「近代時代」到達が必要' },
  { cost: { cash: 65000, scrap: 520, ice: 220 }, minEra: 5, lockLabel: 'Era 5「現代時代」到達が必要' },
  { cost: { cash: 140000, scrap: 900, ice: 500 }, minEra: 6, lockLabel: 'Era 6「近未来時代」到達が必要' },
  { cost: { cash: 280000, scrap: 1400, ice: 850 }, minEra: 6, lockLabel: 'Era 6「近未来時代」到達が必要' },
];

export function getSystematicUpgradeTier(key: UpgradeKey, currentLevel: number): UpgradeTierGate {
  const idx = Math.min(SYSTEMATIC_UPGRADE_TIERS.length - 1, Math.max(0, currentLevel));
  if (key === 'income') {
    return INCOME_UPGRADE_TIERS[Math.min(INCOME_UPGRADE_TIERS.length - 1, Math.max(0, currentLevel))];
  }
  return SYSTEMATIC_UPGRADE_TIERS[idx];
}

export const UPGRADE_FORMULAS = {
  basePlayerSpeed: 220,
  playerSpeedPerLevel: 18,
  baseHenchmanSpeed: 148,
  henchmanSpeedPerLevel: 14,
  /** Retained for backward-compat helpers; player carry is unlimited in-game */
  baseMaxCarry: 999999,
  carryPerLevel: 0,
  harvestYieldPerLevel: 0.18,
  fortressAutoSpeedPerLevel: 0.12,
  henchmanCarryPerLevel: 2,
  baseHarvestPower: 1,
  harvestPowerPerLevel: 0.48,
  basePlayerAttackDamage: 14,
  playerAttackDamagePerLevel: 8,
  baseAttackCooldown: 0.44,
  attackCooldownStep: 0.025,
  minAttackCooldown: 0.22,
  baseHarvestCooldown: 0.42,
  harvestCooldownStep: 0.026,
  minHarvestCooldown: 0.20,
  baseBodyguardDamage: 24,
  bodyguardDamagePerLevel: 6,
  incomeBonusPerLevel: 0.22,
  goldVaultIncomeBonus: 0.30,
  neoExchangeIncomeBonus: 0.45,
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

export function getBaseMaxCarry(_carryLevel: number): number {
  return UPGRADE_FORMULAS.baseMaxCarry;
}

export function getBaseHarvestYieldMultiplier(carryLevel: number): number {
  return 1 + Math.max(0, carryLevel) * UPGRADE_FORMULAS.harvestYieldPerLevel;
}

export function getBaseFortressAutoSpeedMult(carryLevel: number): number {
  return 1 + Math.max(0, carryLevel) * UPGRADE_FORMULAS.fortressAutoSpeedPerLevel;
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

export function getBaseIncomeMultiplier(
  incomeLevel: number,
  hasGoldVault: boolean,
  hasNeoExchange = false
): number {
  return (
    1 +
    incomeLevel * UPGRADE_FORMULAS.incomeBonusPerLevel +
    (hasGoldVault ? UPGRADE_FORMULAS.goldVaultIncomeBonus : 0) +
    (hasNeoExchange ? UPGRADE_FORMULAS.neoExchangeIncomeBonus : 0)
  );
}
