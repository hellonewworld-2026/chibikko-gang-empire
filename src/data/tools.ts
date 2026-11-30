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
    name: '原始の木の枝＆石斧',
    shortName: 'Tier 1 原始',
    icon: '🪨',
    unlockTechId: null,
    harvestPowerMult: 1.0,
    obstacleClearMult: 1.0,
    combatDamageBonus: 0,
    color: '#a16207',
    description: '空き地の木箱や薄い雪山を崩せる初期道具',
    requiredWarning: '',
  },
  2: {
    tier: 2,
    id: 'iron_diy',
    name: '鉄製DIYバール＆ノコギリ',
    shortName: 'Tier 2 鉄製DIY',
    icon: '🛠️',
    unlockTechId: 'iron_forging',
    harvestPowerMult: 1.45,
    obstacleClearMult: 1.5,
    combatDamageBonus: 8,
    color: '#64748b',
    description: '角材パレットや崩れたガレキを突破できる鉄製ツール',
    requiredWarning: '🔒 要: Tier 2 技術/ツール（鉄工鍛造）',
  },
  3: {
    tier: 3,
    id: 'power_tools',
    name: '電動ドリル＆重機カッター',
    shortName: 'Tier 3 電動重機',
    icon: '⚡',
    unlockTechId: 'power_tools',
    harvestPowerMult: 2.1,
    obstacleClearMult: 2.25,
    combatDamageBonus: 20,
    color: '#f59e0b',
    description: '鉄コンテナや厚氷バリケードを粉砕する電動重機',
    requiredWarning: '🔒 要: Tier 3 技術/ツール（電動重機開発）',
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
    description: '黄金コンテナを含む全資源を瞬時に採掘する最終兵器',
    requiredWarning: '🔒 要: Tier 4 技術/ツール（プラズマ採掘）',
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
    name: '厚手マフラー＆防寒コート',
    icon: '🧣',
    coldResist: 0.35,
    maxHpBonus: 15,
    damageReduction: 0,
    description: '寒気ダメージを35%軽減し最大HP+15',
  },
  thermal_suit: {
    id: 'thermal_suit',
    tier: 2,
    name: '電熱サーマルスーツ',
    icon: '🦺',
    coldResist: 0.7,
    maxHpBonus: 35,
    damageReduction: 0.1,
    description: '極寒の冷え込みを70%軽減し最大HP+35・被ダメ-10%',
  },
  energy_shield: {
    id: 'energy_shield',
    tier: 3,
    name: '近未来エネルギー防壁',
    icon: '🛡️',
    coldResist: 0.85,
    maxHpBonus: 80,
    damageReduction: 0.25,
    description: '極寒耐性85%・最大HP+80・敵ダメージ25%軽減',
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
