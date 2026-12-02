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
    rankName: '貧乏人キッズ',
    eraName: '原始・極寒時代',
    outfitDesc: 'ボロ着・木の枝・石斧',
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
    rankName: '路地裏チンピラ',
    eraName: '路地裏・鉄工時代',
    outfitDesc: 'スカジャン・木製バット',
    suitColor: '#1d4ed8',
    accentColor: '#f59e0b',
    hatStyle: 'pompadour',
    weaponStyle: 'bat',
    baseMaxHp: 120,
    eraAttackBonus: 5,
  },
  {
    era: 3,
    spriteId: 'boss_lv3',
    actionSpriteId: BOSS_ACTION_PORTRAIT_SPRITE_ID,
    rankName: '組の若手',
    eraName: 'レンガ・蒸気産業時代',
    outfitDesc: '濃紺スーツ・玩具ライフル',
    suitColor: '#1e3a5f',
    accentColor: '#dc2626',
    hatStyle: 'slick',
    weaponStyle: 'toy_rifle',
    baseMaxHp: 145,
    eraAttackBonus: 12,
  },
  {
    era: 4,
    spriteId: 'boss_lv4',
    rankName: '若頭・幹部',
    eraName: '現代・メトロポリス時代',
    outfitDesc: 'ピンストライプ・サングラス・トミーガン',
    suitColor: '#1f2937',
    accentColor: '#e5e7eb',
    hatStyle: 'sunglasses',
    weaponStyle: 'tommy_gun',
    baseMaxHp: 175,
    eraAttackBonus: 22,
  },
  {
    era: 5,
    spriteId: 'boss_lv5',
    rankName: '大親分・ドン',
    eraName: 'ハイテク・電脳時代',
    outfitDesc: '白スーツ・フェドラ帽・黄金トミーガン',
    suitColor: '#f8fafc',
    accentColor: '#fbbf24',
    hatStyle: 'fedora',
    weaponStyle: 'gold_tommy',
    baseMaxHp: 210,
    eraAttackBonus: 36,
  },
  {
    era: 6,
    spriteId: 'boss_lv6',
    rankName: 'ギャング帝国トップ',
    eraName: '近未来・ネオ帝国時代',
    outfitDesc: '真紅マント・黄金王冠・プラズマ王笏',
    suitColor: '#991b1b',
    accentColor: '#fde047',
    hatStyle: 'crown',
    weaponStyle: 'plasma_scepter',
    baseMaxHp: 260,
    eraAttackBonus: 55,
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
    title: '熱血若手',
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
    title: '姉御肌メカニック',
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
    title: 'エリート参謀',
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
    title: '黒スーツ用心棒',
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
    spriteId: 'enemy_punk_boy',
    zone: 2,
    isMiniBoss: false,
    baseHp: 42,
    baseAttack: 8,
    speed: 104,
    attackRange: 42,
    attackCooldown: 1.15,
    bountyCash: 18,
    dropItem: 'wood',
    dropAmount: 2,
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
    spriteId: 'enemy_sukeban',
    zone: 2,
    isMiniBoss: false,
    baseHp: 50,
    baseAttack: 11,
    speed: 112,
    attackRange: 46,
    attackCooldown: 1.0,
    bountyCash: 24,
    dropItem: 'scrap',
    dropAmount: 2,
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
    spriteId: 'enemy_elite_thug',
    zone: 3,
    isMiniBoss: false,
    baseHp: 110,
    baseAttack: 18,
    speed: 108,
    attackRange: 52,
    attackCooldown: 0.95,
    bountyCash: 48,
    dropItem: 'scrap',
    dropAmount: 4,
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
    spriteId: 'enemy_rival_boss',
    zone: 3,
    isMiniBoss: true,
    baseHp: 240,
    baseAttack: 28,
    speed: 92,
    attackRange: 58,
    attackCooldown: 1.25,
    bountyCash: 120,
    dropItem: 'ice',
    dropAmount: 5,
    primitiveDropItem: 'fur',
    primitiveDropAmount: 8,
    hatColor: '#b45309',
    jacketColor: '#eab308',
    scale: 1.28,
  },
};

export function getEnemyDisplayName(archetype: EnemyArchetype, hqLevel: number): string {
  const def = ENEMIES[archetype];
  return hqLevel === 1 ? def.primitiveName : def.name;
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
