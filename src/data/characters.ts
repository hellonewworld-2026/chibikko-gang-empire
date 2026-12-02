import type { CarryItemId } from './items';
import type { EraLevel } from './tools';

export const BOSS_ACTION_PORTRAIT_SPRITE_ID = 'boss_action_lv3' as const;
export const TITLE_KEYART_SPRITE_ID = 'ui_title_keyart' as const;

export interface BossStageDef {
  readonly era: EraLevel;
  readonly spriteId: `boss_lv${EraLevel}`;
  readonly actionSpriteId?: typeof BOSS_ACTION_PORTRAIT_SPRITE_ID;
  readonly rankName: string;
  readonly eraName: string;
  readonly outfitDesc: string;
  readonly suitColor: string;
  readonly accentColor: string;
  readonly hatStyle: 'none' | 'pompadour' | 'slick' | 'sunglasses' | 'fedora' | 'crown';
  readonly weaponStyle: 'stick' | 'bat' | 'toy_rifle' | 'tommy_gun' | 'gold_tommy' | 'plasma_scepter';
  readonly baseMaxHp: number;
  readonly eraAttackBonus: number;
}

export const ALLY_IDS = ['ally_pochi', 'ally_tama', 'ally_kuro', 'ally_gori'] as const;
export type AllyId = (typeof ALLY_IDS)[number];
export type AllyRole = 'hauler' | 'bodyguard';

export interface AllyDef {
  readonly id: AllyId;
  readonly facilityId: 'henchman_1' | 'henchman_2' | 'henchman_3' | 'bodyguard_post';
  readonly name: string;
  readonly title: string;
  readonly eraTitles: Readonly<Record<EraLevel, string>>;
  readonly role: AllyRole;
  readonly spriteId: AllyId;
  readonly capColor: string;
  readonly outfitColor: string;
  readonly baseCarry: number;
  readonly speedMult: number;
  readonly harvestPower: number;
  readonly baseAttackDamage: number;
  readonly scale: number;
}

export const ENEMY_ARCHETYPES = ['punk_boy', 'sukeban', 'elite_thug', 'rival_boss'] as const;
export type EnemyArchetype = (typeof ENEMY_ARCHETYPES)[number];

export interface EnemyArchetypeDef {
  readonly id: EnemyArchetype;
  readonly name: string;
  readonly primitiveName: string;
  readonly eraNames: Readonly<Record<EraLevel, string>>;
  readonly spriteId: `enemy_${EnemyArchetype}`;
  readonly zone: 2 | 3 | 4;
  readonly isMiniBoss: boolean;
  readonly baseHp: number;
  readonly baseAttack: number;
  readonly speed: number;
  readonly attackRange: number;
  readonly attackCooldown: number;
  readonly bountyCash: number;
  readonly dropItem: CarryItemId;
  readonly dropAmount: number;
  readonly primitiveDropItem: CarryItemId;
  readonly primitiveDropAmount: number;
  readonly hatColor: string;
  readonly jacketColor: string;
  readonly scale: number;
}

export const MOB_ARCHETYPES = [
  'kid_boy',
  'kid_girl',
  'young_woman',
  'auntie',
  'grandpa',
  'grandma',
] as const;
export type MobArchetype = (typeof MOB_ARCHETYPES)[number];

export interface MobArchetypeDef {
  readonly id: MobArchetype;
  readonly name: string;
  readonly spriteId: `mob_${MobArchetype}`;
  readonly walkSpeed: number;
  readonly spendMult: number;
  readonly tipWeight: number;
  readonly shirtColor: string;
  readonly hairColor: string;
  readonly scale: number;
}

export const BOSS_STAGES: readonly BossStageDef[] = [
  {
    era: 1,
    spriteId: 'boss_lv1',
    rankName: '原始のちび親分',
    eraName: '原始時代',
    outfitDesc: '獣皮マント・木のこん棒・打製石斧',
    suitColor: '#78716c',
    accentColor: '#a8a29e',
    hatStyle: 'none',
    weaponStyle: 'stick',
    baseMaxHp: 100,
    eraAttackBonus: 0,
  },
  {
    era: 2,
    spriteId: 'boss_lv2',
    rankName: '古代ブロンズ首長',
    eraName: '古代時代',
    outfitDesc: '貫頭衣＆青銅胸当て・月桂冠サークレット・青銅剣',
    suitColor: '#b91c1c',
    accentColor: '#d97706',
    hatStyle: 'pompadour',
    weaponStyle: 'bat',
    baseMaxHp: 130,
    eraAttackBonus: 8,
  },
  {
    era: 3,
    spriteId: 'boss_lv3',
    actionSpriteId: BOSS_ACTION_PORTRAIT_SPRITE_ID,
    rankName: '中世ギャング領主',
    eraName: '中世時代',
    outfitDesc: '陣羽織＆軽甲冑・鉄冠兜・戦槌＆広刃剣',
    suitColor: '#1e3a8a',
    accentColor: '#dc2626',
    hatStyle: 'slick',
    weaponStyle: 'toy_rifle',
    baseMaxHp: 165,
    eraAttackBonus: 16,
  },
  {
    era: 4,
    spriteId: 'boss_lv4',
    rankName: '蒸気産業の若頭',
    eraName: '近代時代',
    outfitDesc: '三つ揃えコート・真鍮ゴーグル帽・蒸気ライフル',
    suitColor: '#374151',
    accentColor: '#ca8a04',
    hatStyle: 'sunglasses',
    weaponStyle: 'tommy_gun',
    baseMaxHp: 210,
    eraAttackBonus: 28,
  },
  {
    era: 5,
    spriteId: 'boss_lv5',
    rankName: '現代メトロポリス親分',
    eraName: '現代時代',
    outfitDesc: '白ダブルスーツ・フェドラ帽・黄金トミーガン',
    suitColor: '#f8fafc',
    accentColor: '#fbbf24',
    hatStyle: 'fedora',
    weaponStyle: 'gold_tommy',
    baseMaxHp: 265,
    eraAttackBonus: 44,
  },
  {
    era: 6,
    spriteId: 'boss_lv6',
    rankName: 'ネオ帝国ギャング皇帝',
    eraName: '近未来時代',
    outfitDesc: '真紅ホロマント・黄金サイバー王冠・プラズマ王笏',
    suitColor: '#991b1b',
    accentColor: '#fde047',
    hatStyle: 'crown',
    weaponStyle: 'plasma_scepter',
    baseMaxHp: 340,
    eraAttackBonus: 68,
  },
];

export const BOSS_STAGE_MAP: Readonly<Record<EraLevel, BossStageDef>> = {
  1: BOSS_STAGES[0],
  2: BOSS_STAGES[1],
  3: BOSS_STAGES[2],
  4: BOSS_STAGES[3],
  5: BOSS_STAGES[4],
  6: BOSS_STAGES[5],
};

export const ALLIES: Readonly<Record<AllyId, AllyDef>> = {
  ally_pochi: {
    id: 'ally_pochi',
    facilityId: 'henchman_1',
    name: 'ポチ',
    title: '駆け出し交易使',
    eraTitles: {
      1: '見習い狩人',
      2: '駆け出し交易使',
      3: '城下の飛脚小姓',
      4: '蒸気配送の若衆',
      5: '熱血若手エース',
      6: 'ホバー便パイロット',
    },
    role: 'hauler',
    spriteId: 'ally_pochi',
    capColor: '#2563eb',
    outfitColor: '#3b82f6',
    baseCarry: 6,
    speedMult: 1.0,
    harvestPower: 1.35,
    baseAttackDamage: 0,
    scale: 0.88,
  },
  ally_tama: {
    id: 'ally_tama',
    facilityId: 'henchman_2',
    name: 'タマ',
    title: '青銅の鍛冶娘',
    eraTitles: {
      1: '石器の女職人',
      2: '青銅の鍛冶娘',
      3: '城下ギルドの棟梁娘',
      4: '蒸気機関の技師姉御',
      5: '姉御肌メカニック',
      6: 'ナノ工学チーフ技師',
    },
    role: 'hauler',
    spriteId: 'ally_tama',
    capColor: '#ea580c',
    outfitColor: '#f97316',
    baseCarry: 8,
    speedMult: 1.05,
    harvestPower: 1.55,
    baseAttackDamage: 0,
    scale: 0.88,
  },
  ally_kuro: {
    id: 'ally_kuro',
    facilityId: 'henchman_3',
    name: 'クロ',
    title: '隠密忍び・参謀',
    eraTitles: {
      1: '影の斥候',
      2: '古代軍師・書記官',
      3: '隠密忍び・宮廷参謀',
      4: '文明開化の諜報参謀',
      5: 'エリート電脳参謀',
      6: '量子AI統括参謀',
    },
    role: 'hauler',
    spriteId: 'ally_kuro',
    capColor: '#15803d',
    outfitColor: '#16a34a',
    baseCarry: 10,
    speedMult: 1.2,
    harvestPower: 1.75,
    baseAttackDamage: 0,
    scale: 0.9,
  },
  ally_gori: {
    id: 'ally_gori',
    facilityId: 'bodyguard_post',
    name: 'ゴリさん',
    title: '近衛騎士・用心棒',
    eraTitles: {
      1: '剛力の熊殺し',
      2: '古代剣闘士・防人',
      3: '黒甲冑の近衛騎士',
      4: '鉄拳の番頭用心棒',
      5: '黒スーツ用心棒',
      6: 'パワード・イージス護衛官',
    },
    role: 'bodyguard',
    spriteId: 'ally_gori',
    capColor: '#111827',
    outfitColor: '#1f2937',
    baseCarry: 0,
    speedMult: 1.15,
    harvestPower: 0,
    baseAttackDamage: 24,
    scale: 1.08,
  },
};

export const ALLY_LIST: readonly AllyDef[] = ALLY_IDS.map((id) => ALLIES[id]);

export const ENEMIES: Readonly<Record<EnemyArchetype, EnemyArchetypeDef>> = {
  punk_boy: {
    id: 'punk_boy',
    name: 'リーゼント少年',
    primitiveName: '石槍の蛮族',
    eraNames: {
      1: '石槍の蛮族',
      2: '青銅剣の略奪兵',
      3: '野武士・ならず者',
      4: '路地ギャング書生',
      5: 'リーゼント少年',
      6: 'サイバー暴走キッズ',
    },
    spriteId: 'enemy_punk_boy',
    zone: 2,
    isMiniBoss: false,
    baseHp: 42,
    baseAttack: 8,
    speed: 104,
    attackRange: 42,
    attackCooldown: 1.15,
    bountyCash: 28,
    dropItem: 'wood',
    dropAmount: 4,
    primitiveDropItem: 'wood',
    primitiveDropAmount: 4,
    hatColor: '#7c3aed',
    jacketColor: '#312e81',
    scale: 0.96,
  },
  sukeban: {
    id: 'sukeban',
    name: 'スケバン少女',
    primitiveName: '獣皮の女戦士',
    eraNames: {
      1: '獣皮の女戦士',
      2: '巫女剣士・アマゾネス',
      3: '薙刀くノ一・女騎士',
      4: 'ハイカラ女番長',
      5: 'スケバン少女',
      6: 'プラズマ女剣客',
    },
    spriteId: 'enemy_sukeban',
    zone: 2,
    isMiniBoss: false,
    baseHp: 50,
    baseAttack: 11,
    speed: 112,
    attackRange: 46,
    attackCooldown: 1.0,
    bountyCash: 38,
    dropItem: 'scrap',
    dropAmount: 3,
    primitiveDropItem: 'fur',
    primitiveDropAmount: 2,
    hatColor: '#be123c',
    jacketColor: '#1e1b4b',
    scale: 0.96,
  },
  elite_thug: {
    id: 'elite_thug',
    name: '武装精鋭チンピラ',
    primitiveName: '骨兜の重戦士',
    eraNames: {
      1: '骨兜の重戦士',
      2: '重装盾槍兵',
      3: '黒鎧の重装騎士',
      4: '鉄甲の蒸気用心棒',
      5: '武装精鋭チンピラ',
      6: 'パワード装甲衛兵',
    },
    spriteId: 'enemy_elite_thug',
    zone: 3,
    isMiniBoss: false,
    baseHp: 110,
    baseAttack: 18,
    speed: 108,
    attackRange: 52,
    attackCooldown: 0.95,
    bountyCash: 95,
    dropItem: 'scrap',
    dropAmount: 6,
    primitiveDropItem: 'stone',
    primitiveDropAmount: 4,
    hatColor: '#059669',
    jacketColor: '#1f2937',
    scale: 1.08,
  },
  rival_boss: {
    id: 'rival_boss',
    name: 'ライバル組長',
    primitiveName: '北のマンモス族長',
    eraNames: {
      1: '北のマンモス族長',
      2: '隣国の古代豪族長',
      3: '氷城の覇王・大名',
      4: '暗黒財閥の頭目',
      5: 'ライバル組長',
      6: 'ネオ・シンジケート総帥',
    },
    spriteId: 'enemy_rival_boss',
    zone: 3,
    isMiniBoss: true,
    baseHp: 240,
    baseAttack: 28,
    speed: 92,
    attackRange: 58,
    attackCooldown: 1.25,
    bountyCash: 280,
    dropItem: 'ice',
    dropAmount: 8,
    primitiveDropItem: 'fur',
    primitiveDropAmount: 8,
    hatColor: '#b45309',
    jacketColor: '#eab308',
    scale: 1.28,
  },
};

export function getEnemyDisplayName(archetype: EnemyArchetype, hqLevel: number): string {
  const def = ENEMIES[archetype];
  const clamped = Math.max(1, Math.min(6, Math.floor(hqLevel))) as EraLevel;
  return def.eraNames[clamped] ?? (hqLevel === 1 ? def.primitiveName : def.name);
}

export function getAllyDisplayTitle(allyId: AllyId, hqLevel: number): string {
  const def = ALLIES[allyId];
  const clamped = Math.max(1, Math.min(6, Math.floor(hqLevel))) as EraLevel;
  return def.eraTitles[clamped] ?? def.title;
}

export const ENEMY_LIST: readonly EnemyArchetypeDef[] = ENEMY_ARCHETYPES.map((id) => ENEMIES[id]);

export const MOBS: Readonly<Record<MobArchetype, MobArchetypeDef>> = {
  kid_boy: {
    id: 'kid_boy',
    name: '男の子',
    spriteId: 'mob_kid_boy',
    walkSpeed: 102,
    spendMult: 0.9,
    tipWeight: 0.8,
    shirtColor: '#38bdf8',
    hairColor: '#451a03',
    scale: 0.88,
  },
  kid_girl: {
    id: 'kid_girl',
    name: '女の子',
    spriteId: 'mob_kid_girl',
    walkSpeed: 100,
    spendMult: 0.95,
    tipWeight: 0.9,
    shirtColor: '#f472b6',
    hairColor: '#78350f',
    scale: 0.86,
  },
  young_woman: {
    id: 'young_woman',
    name: 'OLお姉さん',
    spriteId: 'mob_young_woman',
    walkSpeed: 98,
    spendMult: 1.15,
    tipWeight: 1.1,
    shirtColor: '#a78bfa',
    hairColor: '#292524',
    scale: 1.0,
  },
  auntie: {
    id: 'auntie',
    name: 'おばちゃん',
    spriteId: 'mob_auntie',
    walkSpeed: 90,
    spendMult: 1.2,
    tipWeight: 1.3,
    shirtColor: '#fb923c',
    hairColor: '#57534e',
    scale: 1.0,
  },
  grandpa: {
    id: 'grandpa',
    name: 'おじいちゃん',
    spriteId: 'mob_grandpa',
    walkSpeed: 82,
    spendMult: 1.25,
    tipWeight: 1.4,
    shirtColor: '#34d399',
    hairColor: '#e2e8f0',
    scale: 0.96,
  },
  grandma: {
    id: 'grandma',
    name: 'おばあちゃん',
    spriteId: 'mob_grandma',
    walkSpeed: 80,
    spendMult: 1.2,
    tipWeight: 1.5,
    shirtColor: '#facc15',
    hairColor: '#f1f5f9',
    scale: 0.94,
  },
};

export const MOB_LIST: readonly MobArchetypeDef[] = MOB_ARCHETYPES.map((id) => MOBS[id]);

export function getBossStageDef(era: EraLevel): BossStageDef {
  return BOSS_STAGE_MAP[era];
}

export function getAllyDef(id: AllyId): AllyDef {
  return ALLIES[id];
}

export function getAllyByFacilityId(facilityId: string): AllyDef | undefined {
  return ALLY_LIST.find((ally) => ally.facilityId === facilityId);
}

export function getEnemyArchetypeDef(id: EnemyArchetype): EnemyArchetypeDef {
  return ENEMIES[id];
}

export function getMobArchetypeDef(id: MobArchetype): MobArchetypeDef {
  return MOBS[id];
}
