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
  readonly harvestYieldMult?: number;
  readonly autoGeneratorSpeedMult?: number;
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
  // ================= Era 1: 原始時代 =================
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
      coldResistBonus: 0.05,
    },
    summary: '暖房圏+35・焚き火回復+35%・防寒+5%',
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
      harvestSpeedMult: 1.25,
      harvestYieldMult: 1.20,
    },
    summary: '採集速度+25%・収穫量+20%',
    description: '鋭い打製石斧と石つるはしを量産し、原始の採集効率と収穫量を大幅強化する。',
  },
  {
    id: 'fur_clothing',
    name: '毛皮の防寒コート',
    icon: '🧥',
    requiredEra: 1,
    prerequisiteTechIds: ['fire_craft'],
    cost: { wood: 65, stone: 35, fur: 42 },
    scienceScore: 16,
    effects: {
      coldResistBonus: 0.12,
      maxHpBonus: 15,
    },
    summary: '防寒耐性+12%・最大HP+15',
    description: 'なめした毛皮で全身を包み、大寒波や遠方の極寒マスでも長く活動できるようにする。',
  },
  {
    id: 'tribal_tactics',
    name: '骨やり＆部族防衛陣',
    icon: '🏹',
    requiredEra: 1,
    prerequisiteTechIds: ['stone_tools', 'fur_clothing'],
    cost: { wood: 115, stone: 85, meat: 60, fur: 55 },
    scienceScore: 22,
    effects: {
      combatDamageMult: 1.35,
      crewSpeedMult: 1.15,
      maxHpBonus: 30,
    },
    summary: '攻撃力+35%・仲間速度+15%・最大HP+30',
    description: '骨やりと合図の角笛で部族を統率し、隣の蛮族の襲撃と族長戦に備える。',
  },

  // ================= Era 2: 古代時代 =================
  {
    id: 'iron_forging',
    name: '青銅・鉄器鍛造',
    icon: '🛠️',
    requiredEra: 2,
    prerequisiteTechIds: [],
    cost: { wood: 160, stone: 90, cash: 850 },
    scienceScore: 18,
    effects: {
      unlockedToolTier: 2,
      harvestSpeedMult: 1.20,
    },
    summary: 'Tier 2 青銅・鉄器ツール解禁・採集速度+20%',
    description: '青銅と鍛造鉄のつるはしを鋳造し、角材パレットや崩れたガレキを突破できるようにする。',
  },
  {
    id: 'warm_scarf',
    name: '古代織物マント＆防寒外套',
    icon: '🧣',
    requiredEra: 2,
    prerequisiteTechIds: ['fire_craft'],
    cost: { wood: 140, fur: 60, cash: 1150 },
    scienceScore: 15,
    effects: {
      grantsColdGear: 'warm_scarf',
      warmRadiusBonus: 45,
    },
    summary: '防寒装備 Tier 1（寒気-25%・最大HP+20）・暖房圏+45',
    description: '厚手の古代織物マントと外套で中周古道の冷え込みを大きく軽減する。',
  },

  // ================= Era 3: 中世時代 =================
  {
    id: 'steam_heating',
    name: '城塞温水床暖房（ハイポコースト網）',
    icon: '♨️',
    requiredEra: 3,
    prerequisiteTechIds: ['fire_craft'],
    cost: { wood: 320, scrap: 85, cash: 4200 },
    scienceScore: 20,
    effects: {
      warmRadiusBonus: 130,
      campfireHealMult: 1.35,
      coldResistBonus: 0.06,
      autoGeneratorSpeedMult: 1.15,
    },
    summary: '暖房圏+130・回復+35%・防寒+6%・自動生産+15%',
    description: '石造りの城下町全体へ温水配管と囲炉裏網を張り巡らせ、生産効率と暖房圏を一気に拡張。',
  },
  {
    id: 'gang_tactics',
    name: '騎士＆武者・城塞陣形戦術',
    icon: '⚔️',
    requiredEra: 3,
    prerequisiteTechIds: ['iron_forging'],
    cost: { wood: 280, scrap: 105, cash: 5400 },
    scienceScore: 18,
    effects: {
      combatDamageMult: 1.25,
      crewSpeedMult: 1.20,
      maxHpBonus: 30,
    },
    summary: '攻撃力+25%・仲間速度+20%・最大HP+30',
    description: '騎士と侍の連携戦術を鍛え上げ、中世城塞の防衛と外周拠点攻略を盤石にする。',
  },

  // ================= Era 4: 近代時代 =================
  {
    id: 'power_tools',
    name: '蒸気機関＆近代削岩重機',
    icon: '⚡',
    requiredEra: 4,
    prerequisiteTechIds: ['iron_forging'],
    cost: { wood: 600, scrap: 260, cash: 22000 },
    scienceScore: 25,
    effects: {
      unlockedToolTier: 3,
      harvestSpeedMult: 1.25,
    },
    summary: 'Tier 3 近代重機解禁・採集速度+25%',
    description: '蒸気圧ドリルと重機カッターで凍結鉄コンテナと厚氷バリケードを粉砕可能にする。',
  },
  {
    id: 'urban_neon',
    name: 'ガス灯＆文明開化商店街',
    icon: '🏮',
    requiredEra: 4,
    prerequisiteTechIds: [],
    cost: { wood: 550, scrap: 320, cash: 34000 },
    scienceScore: 20,
    effects: {
      shopIncomeMult: 1.30,
      customerSpawnMult: 1.35,
    },
    summary: '店舗収益+30%・来客増加+35%',
    description: '赤レンガ通りを照らすガス灯とハイカラ看板で街の賑わいと売上を大きく伸ばす。',
  },

  // ================= Era 5: 現代時代 =================
  {
    id: 'thermal_suit',
    name: '電熱サーマルスーツ',
    icon: '🦺',
    requiredEra: 5,
    prerequisiteTechIds: ['warm_scarf', 'steam_heating'],
    cost: { scrap: 850, ice: 420, cash: 78000 },
    scienceScore: 28,
    effects: {
      grantsColdGear: 'thermal_suit',
    },
    summary: '防寒装備 Tier 2（寒気-45%・HP+55・被ダメ-12%）',
    description: '現代の電熱ヒーター内蔵スーツで夜間や寒波の最外周探索を安全にこなせる。',
  },
  {
    id: 'cyber_logistics',
    name: '現代オート物流ネットワーク',
    icon: '🤖',
    requiredEra: 5,
    prerequisiteTechIds: ['gang_tactics'],
    cost: { scrap: 1100, ice: 560, cash: 112000 },
    scienceScore: 30,
    effects: {
      crewSpeedMult: 1.30,
      crewCarryBonus: 8,
      harvestYieldMult: 1.35,
      autoGeneratorSpeedMult: 1.30,
    },
    summary: '仲間速度+30%・収穫量+35%・全自動生産+30%',
    description: '電脳物流制御で仲間と自動施設の効率を飛躍的に高め、現代都市の供給網を完成させる。',
  },

  // ================= Era 6: 近未来時代 =================
  {
    id: 'plasma_mining',
    name: 'プラズマ採掘技術',
    icon: '🔮',
    requiredEra: 6,
    prerequisiteTechIds: ['power_tools'],
    cost: { scrap: 1700, ice: 1100, cash: 160000 },
    scienceScore: 35,
    effects: {
      unlockedToolTier: 4,
      harvestSpeedMult: 1.30,
      harvestYieldMult: 1.30,
    },
    summary: 'Tier 4 プラズマ採掘リグ解禁・採集+30%・収穫量+30%',
    description: '近未来プラズマビームで最外周の黄金コンテナを瞬時に採掘できるようになる。',
  },
  {
    id: 'energy_shield',
    name: 'エネルギー防壁',
    icon: '🛡️',
    requiredEra: 6,
    prerequisiteTechIds: ['thermal_suit'],
    cost: { scrap: 2100, ice: 1450, cash: 230000 },
    scienceScore: 35,
    effects: {
      grantsColdGear: 'energy_shield',
    },
    summary: '防寒装備 Tier 3（寒気-52%・HP+110・被ダメ-28%）',
    description: '携行型エネルギー防壁で極寒フロンティアの吹雪とネオ総帥の猛攻を弾く。',
  },
  {
    id: 'neo_empire_core',
    name: 'ネオ帝国コア',
    icon: '🚀',
    requiredEra: 6,
    prerequisiteTechIds: ['plasma_mining', 'cyber_logistics'],
    cost: { wood: 4000, scrap: 3100, ice: 2100, cash: 390000 },
    scienceScore: 50,
    effects: {
      warmRadiusBonus: 200,
      coldResistBonus: 0.05,
      globalAllBonusMult: 1.35,
    },
    summary: '暖房圏+200・防寒+5%・全帝国ボーナス+35%',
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
