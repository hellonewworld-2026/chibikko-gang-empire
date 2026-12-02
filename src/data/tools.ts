export const ERA_LEVELS = [1, 2, 3, 4, 5, 6] as const;
export type EraLevel = (typeof ERA_LEVELS)[number];

export const TOOL_TIERS = [1, 2, 3, 4] as const;
export type ToolTier = (typeof TOOL_TIERS)[number];

export const COLD_GEAR_IDS = ['none', 'warm_scarf', 'thermal_suit', 'energy_shield'] as const;
export type ColdGearId = (typeof COLD_GEAR_IDS)[number];

export interface ToolDef {
  readonly tier: ToolTier;
  readonly id: 'primitive_stick' | 'iron_diy' | 'power_tools' | 'plasma_rig';
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  /** TechId string that unlocks this tier (null for Tier 1 starter tool) */
  readonly unlockTechId: string | null;
  readonly harvestPowerMult: number;
  readonly obstacleClearMult: number;
  readonly combatDamageBonus: number;
  readonly color: string;
  readonly description: string;
  readonly requiredWarning: string;
}

export interface ColdGearDef {
  readonly id: ColdGearId;
  readonly tier: 0 | 1 | 2 | 3;
  readonly name: string;
  readonly icon: string;
  /** Base fractional reduction to cold warmth drain (0..0.85) */
  readonly coldResist: number;
  readonly maxHpBonus: number;
  /** Fractional reduction to incoming enemy damage (0..0.25) */
  readonly damageReduction: number;
  readonly description: string;
}

export const TOOLS: Readonly<Record<ToolTier, ToolDef>> = {
  1: {
    tier: 1,
    id: 'primitive_stick',
    name: '原始の木の枝＆打製石斧',
    shortName: 'Tier 1 原始石器',
    icon: '🪨',
    unlockTechId: null,
    harvestPowerMult: 1.0,
    obstacleClearMult: 1.0,
    combatDamageBonus: 0,
    color: '#a16207',
    description: '雪原の落ち枝や岩場・薄い雪山を切り開ける原始の道具',
    requiredWarning: '',
  },
  2: {
    tier: 2,
    id: 'iron_diy',
    name: '青銅＆鉄製つるはし・鋸',
    shortName: 'Tier 2 青銅・鉄器',
    icon: '🛠️',
    unlockTechId: 'iron_forging',
    harvestPowerMult: 1.45,
    obstacleClearMult: 1.5,
    combatDamageBonus: 8,
    color: '#64748b',
    description: '角材パレットや崩れたガレキを突破できる古代・中世の鍛造ツール',
    requiredWarning: '🔒 要: Tier 2 ツール（Era 2「青銅・鉄器鍛造」）',
  },
  3: {
    tier: 3,
    id: 'power_tools',
    name: '蒸気削岩機＆重機カッター',
    shortName: 'Tier 3 近代重機',
    icon: '⚡',
    unlockTechId: 'power_tools',
    harvestPowerMult: 2.1,
    obstacleClearMult: 2.25,
    combatDamageBonus: 20,
    color: '#f59e0b',
    description: '鉄コンテナや厚氷バリケードを粉砕する近代の動力重機',
    requiredWarning: '🔒 要: Tier 3 ツール（Era 4「蒸気機関＆近代削岩重機」）',
  },
  4: {
    tier: 4,
    id: 'plasma_rig',
    name: '近未来プラズマ採掘リグ',
    shortName: 'Tier 4 プラズマ',
    icon: '🔮',
    unlockTechId: 'plasma_mining',
    harvestPowerMult: 3.2,
    obstacleClearMult: 3.5,
    combatDamageBonus: 42,
    color: '#22d3ee',
    description: '黄金コンテナを含む全資源を瞬時に採掘する近未来の最終兵器',
    requiredWarning: '🔒 要: Tier 4 ツール（Era 6「プラズマ採掘技術」）',
  },
};

export const TOOL_LIST: readonly ToolDef[] = TOOL_TIERS.map((tier) => TOOLS[tier]);

export const COLD_GEARS: Readonly<Record<ColdGearId, ColdGearDef>> = {
  none: {
    id: 'none',
    tier: 0,
    name: 'ボロ防寒着（なし）',
    icon: '🧥',
    coldResist: 0,
    maxHpBonus: 0,
    damageReduction: 0,
    description: '防寒装備なし。外周では急速に体温が奪われる',
  },
  warm_scarf: {
    id: 'warm_scarf',
    tier: 1,
    name: '古代織物マント＆防寒外套',
    icon: '🧣',
    coldResist: 0.25,
    maxHpBonus: 20,
    damageReduction: 0,
    description: '寒気ダメージを25%軽減し最大HP+20',
  },
  thermal_suit: {
    id: 'thermal_suit',
    tier: 2,
    name: '電熱サーマルスーツ',
    icon: '🦺',
    coldResist: 0.45,
    maxHpBonus: 55,
    damageReduction: 0.12,
    description: '極寒の冷え込みを45%軽減し最大HP+55・被ダメ-12%',
  },
  energy_shield: {
    id: 'energy_shield',
    tier: 3,
    name: '近未来エネルギー防壁',
    icon: '🛡️',
    coldResist: 0.52,
    maxHpBonus: 110,
    damageReduction: 0.28,
    description: '極寒耐性+52%（累計最大92%）・最大HP+110・敵ダメージ28%軽減',
  },
};

export const COLD_GEAR_LIST: readonly ColdGearDef[] = COLD_GEAR_IDS.map((id) => COLD_GEARS[id]);

export function getToolDef(tier: ToolTier): ToolDef {
  return TOOLS[tier];
}

export function getColdGearDef(id: ColdGearId): ColdGearDef {
  return COLD_GEARS[id];
}

export function formatToolLockedMessage(requiredTier: ToolTier): string {
  return TOOLS[requiredTier].requiredWarning;
}
