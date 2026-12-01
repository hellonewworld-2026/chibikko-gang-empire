import type { ItemCostMap } from './items';
import type { ColdGearId, EraLevel, ToolTier } from './tools';

export const TECH_IDS = [
  'fire_craft',
  'stone_tools',
  'fur_clothing',
  'tribal_tactics',
  'iron_forging',
  'warm_scarf',
  'steam_heating',
  'power_tools',
  'gang_tactics',
  'urban_neon',
  'thermal_suit',
  'cyber_logistics',
  'plasma_mining',
  'energy_shield',
  'neo_empire_core',
] as const;

export const PRIMITIVE_TECH_IDS = [
  'fire_craft',
  'stone_tools',
  'fur_clothing',
  'tribal_tactics',
] as const;

export type TechId = (typeof TECH_IDS)[number];

export interface TechEffects {
  readonly unlockedToolTier?: ToolTier;
  readonly grantsColdGear?: ColdGearId;
  /** Additive cold resistance bonus (non-gear bonus; gear resist comes from COLD_GEARS[highest]) */
  readonly coldResistBonus?: number;
  readonly warmRadiusBonus?: number;
  readonly campfireHealMult?: number;
  readonly combatDamageMult?: number;
  readonly crewSpeedMult?: number;
  readonly crewCarryBonus?: number;
  readonly playerCarryBonus?: number;
  readonly shopIncomeMult?: number;
  readonly customerSpawnMult?: number;
  readonly maxHpBonus?: number;
  readonly damageReductionBonus?: number;
  readonly harvestSpeedMult?: number;
  readonly globalAllBonusMult?: number;
}

export interface TechDef {
  readonly id: TechId;
  readonly name: string;
  readonly icon: string;
  readonly requiredEra: EraLevel;
  readonly prerequisiteTechIds: readonly TechId[];
  readonly cost: ItemCostMap;
  /** Empire science score gained on unlock */
  readonly scienceScore: number;
  readonly effects: TechEffects;
  readonly summary: string;
  readonly description: string;
}

export const TECH_TREE: readonly TechDef[] = [
  {
    id: 'fire_craft',
    name: '火起こし＆石囲い炉',
    icon: '🔥',
    requiredEra: 1,
    prerequisiteTechIds: [],
    cost: { wood: 26, stone: 10 },
    scienceScore: 12,
    effects: {
      warmRadiusBonus: 35,
      campfireHealMult: 1.35,
      coldResistBonus: 0.08,
    },
    summary: '暖房圏+35・焚き火回復+35%・防寒+8%',
    description: '大焚き火を石で囲い、燃料効率と暖かいマスを広げる原始の基礎技術。',
  },
  {
    id: 'stone_tools',
    name: '打製石器（石斧＆石つるはし）',
    icon: '🪓',
    requiredEra: 1,
    prerequisiteTechIds: ['fire_craft'],
    cost: { wood: 75, stone: 55 },
    scienceScore: 18,
    effects: {
      unlockedToolTier: 2,
      harvestSpeedMult: 1.2,
    },
    summary: 'Tier 2 石器ツール解禁・採集速度+20%',
    description: '石斧と石つるはしを打ち出し、硬い岩場・獣の巣・外周の障害物を切り開く。',
  },
  {
    id: 'fur_clothing',
    name: '毛皮の防寒コート',
    icon: '🧥',
    requiredEra: 1,
    prerequisiteTechIds: ['fire_craft'],
    cost: { wood: 65, stone: 35, fur: 40 },
    scienceScore: 16,
    effects: {
      grantsColdGear: 'warm_scarf',
      coldResistBonus: 0.12,
    },
    summary: '防寒装備 Tier 1・寒波耐性大幅アップ',
    description: 'なめした毛皮で全身を包み、大寒波や遠方の極寒マスでも活動できるようにする。',
  },
  {
    id: 'tribal_tactics',
    name: '骨やり＆部族防衛陣',
    icon: '🦴',
    requiredEra: 1,
    prerequisiteTechIds: ['stone_tools', 'fur_clothing'],
    cost: { wood: 110, stone: 80, meat: 55, fur: 48 },
    scienceScore: 22,
    effects: {
      combatDamageMult: 1.35,
      crewSpeedMult: 1.15,
      maxHpBonus: 30,
    },
    summary: '攻撃力+35%・仲間速度+15%・最大HP+30',
    description: '骨やりと合図の角笛で部族を統率し、隣の部族の襲撃と族長戦に備える。',
  },
  {
    id: 'iron_forging',
    name: '鉄工鍛造',
    icon: '🛠️',
    requiredEra: 2,
    prerequisiteTechIds: [],
    cost: { wood: 22, cash: 85 },
    scienceScore: 18,
    effects: {
      unlockedToolTier: 2,
      harvestSpeedMult: 1.15,
    },
    summary: 'Tier 2 鉄製DIYツール解禁・採集速度+15%',
    description: '鉄製バール＆ノコギリを鍛造し、角材パレットや崩れたガレキを突破できるようになる。',
  },
  {
    id: 'warm_scarf',
    name: '厚手防寒マフラー＆コート',
    icon: '🧣',
    requiredEra: 2,
    prerequisiteTechIds: ['fire_craft'],
    cost: { wood: 18, cash: 95 },
    scienceScore: 15,
    effects: {
      grantsColdGear: 'warm_scarf',
    },
    summary: '防寒装備 Tier 1（寒気-35%・最大HP+15）',
    description: '厚手マフラーと防寒コートで中周エリアの冷え込みを大きく軽減する。',
  },
  {
    id: 'steam_heating',
    name: '蒸気暖房パイプ網',
    icon: '♨️',
    requiredEra: 3,
    prerequisiteTechIds: ['fire_craft'],
    cost: { wood: 32, scrap: 8, cash: 180 },
    scienceScore: 20,
    effects: {
      warmRadiusBonus: 110,
      campfireHealMult: 1.25,
    },
    summary: '暖房圏+110・焚き火回復+25%',
    description: '蒸気ボイラーと地熱パイプでシマの暖房圏を一気に拡張する。',
  },
  {
    id: 'gang_tactics',
    name: '組の連携戦術',
    icon: '🥊',
    requiredEra: 3,
    prerequisiteTechIds: ['iron_forging'],
    cost: { wood: 26, scrap: 6, cash: 210 },
    scienceScore: 18,
    effects: {
      combatDamageMult: 1.25,
      crewSpeedMult: 1.2,
      maxHpBonus: 20,
    },
    summary: '攻撃力+25%・子分速度+20%・最大HP+20',
    description: 'ライバル団キャンプ攻略のための連携戦術と体力強化を叩き込む。',
  },
  {
    id: 'power_tools',
    name: '電動重機開発',
    icon: '⚡',
    requiredEra: 4,
    prerequisiteTechIds: ['iron_forging'],
    cost: { wood: 40, scrap: 18, cash: 340 },
    scienceScore: 25,
    effects: {
      unlockedToolTier: 3,
      harvestSpeedMult: 1.2,
    },
    summary: 'Tier 3 電動重機解禁・採集速度+20%',
    description: '電動ドリル＆重機カッターで鉄コンテナと厚氷バリケードを粉砕可能にする。',
  },
  {
    id: 'urban_neon',
    name: '商業街ネオン開発',
    icon: '🌃',
    requiredEra: 4,
    prerequisiteTechIds: [],
    cost: { wood: 35, scrap: 14, cash: 380 },
    scienceScore: 20,
    effects: {
      shopIncomeMult: 1.25,
      customerSpawnMult: 1.3,
    },
    summary: '店舗収益+25%・来客増加+30%',
    description: '華やかなネオン街灯で老若男女のお客さんを呼び込み、売上を大きく伸ばす。',
  },
  {
    id: 'thermal_suit',
    name: '電熱サーマルスーツ',
    icon: '🦺',
    requiredEra: 5,
    prerequisiteTechIds: ['warm_scarf', 'steam_heating'],
    cost: { scrap: 24, ice: 10, cash: 560 },
    scienceScore: 28,
    effects: {
      grantsColdGear: 'thermal_suit',
    },
    summary: '防寒装備 Tier 2（寒気-70%・HP+35・被ダメ-10%）',
    description: '電熱ヒーター内蔵スーツで夜間や寒波の外周探索を安全にこなせる。',
  },
  {
    id: 'cyber_logistics',
    name: '電脳物流AI',
    icon: '🤖',
    requiredEra: 5,
    prerequisiteTechIds: ['gang_tactics'],
    cost: { scrap: 28, ice: 12, cash: 640 },
    scienceScore: 30,
    effects: {
      crewSpeedMult: 1.3,
      crewCarryBonus: 6,
      playerCarryBonus: 10,
    },
    summary: '子分速度+30%・子分積載+6・ボス積載+10',
    description: '最適ルート制御AIでボスと子分たちの運搬・回収効率を飛躍的に高める。',
  },
  {
    id: 'plasma_mining',
    name: 'プラズマ採掘技術',
    icon: '🔮',
    requiredEra: 6,
    prerequisiteTechIds: ['power_tools'],
    cost: { scrap: 36, ice: 22, cash: 920 },
    scienceScore: 35,
    effects: {
      unlockedToolTier: 4,
      harvestSpeedMult: 1.25,
    },
    summary: 'Tier 4 プラズマ採掘リグ解禁・採集速度+25%',
    description: '近未来プラズマビームで最外周の黄金コンテナを採掘できるようになる。',
  },
  {
    id: 'energy_shield',
    name: 'エネルギー防壁',
    icon: '🛡️',
    requiredEra: 6,
    prerequisiteTechIds: ['thermal_suit'],
    cost: { scrap: 32, ice: 26, cash: 1050 },
    scienceScore: 35,
    effects: {
      grantsColdGear: 'energy_shield',
    },
    summary: '防寒装備 Tier 3（寒気-85%・HP+80・被ダメ-25%）',
    description: '携行型エネルギー防壁で極寒フロンティアの寒気とライバル組長の猛攻を弾く。',
  },
  {
    id: 'neo_empire_core',
    name: 'ネオ帝国コア',
    icon: '🚀',
    requiredEra: 6,
    prerequisiteTechIds: ['plasma_mining', 'cyber_logistics'],
    cost: { wood: 80, scrap: 48, ice: 36, cash: 1600 },
    scienceScore: 50,
    effects: {
      warmRadiusBonus: 180,
      coldResistBonus: 0.07,
      globalAllBonusMult: 1.25,
    },
    summary: '暖房圏+180・防寒+7%・全帝国ボーナス+25%',
    description: '近未来ネオ帝国の心臓炉。街全体を黄金の光と熱で満たし全能力を底上げする究極技術。',
  },
];

export const TECH_MAP: Readonly<Record<TechId, TechDef>> = Object.fromEntries(
  TECH_TREE.map((tech) => [tech.id, tech])
) as Readonly<Record<TechId, TechDef>>;

const TECH_ID_SET: ReadonlySet<string> = new Set(TECH_IDS);

export function getTechDef(id: TechId): TechDef {
  return TECH_MAP[id];
}

export function getTechsByEra(era: EraLevel): TechDef[] {
  return TECH_TREE.filter((tech) => tech.requiredEra === era);
}

export function isTechId(value: unknown): value is TechId {
  return typeof value === 'string' && TECH_ID_SET.has(value);
}
