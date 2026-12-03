import type { EraLevel } from './tools';

export const ITEM_IDS = ['wood', 'stone', 'meat', 'fur', 'scrap', 'ice', 'cash'] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export const CARRY_ITEM_IDS = ['wood', 'stone', 'meat', 'fur', 'scrap', 'ice'] as const;
export type CarryItemId = (typeof CARRY_ITEM_IDS)[number];

export type ItemCostMap = Partial<Record<ItemId, number>>;
export type ItemInventory = Record<ItemId, number>;
export type CarryItemYieldMap = Partial<Record<CarryItemId, number>>;

export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  readonly color: string;
  readonly accentColor: string;
  readonly spriteId:
    | 'item_wood'
    | 'item_stone'
    | 'item_meat'
    | 'item_fur'
    | 'item_scrap'
    | 'item_ice'
    | 'item_coin'
    | 'item_cash';
  readonly carryable: boolean;
  /** Minimum era where this resource is actively introduced in HUD */
  readonly unlockEra: EraLevel;
  /** Clear player-facing hint explaining where to gather this material */
  readonly sourceHint: string;
  /** Base cash value per unit (used from Era 2+ commerce & scoring) */
  readonly baseValue: number;
  /** Vertical spacing in px when rendered in the 2.5D backpack stack */
  readonly stackHeightPx: number;
}

export const ITEMS: Readonly<Record<ItemId, ItemDef>> = {
  wood: {
    id: 'wood',
    name: '木材・薪',
    shortName: '木材',
    icon: '🪵',
    color: '#d97706',
    accentColor: '#fde68a',
    spriteId: 'item_wood',
    carryable: true,
    unlockEra: 1,
    sourceHint: '落ち枝・薪木積みを採取 / 枝拾い小屋',
    baseValue: 2,
    stackHeightPx: 5,
  },
  stone: {
    id: 'stone',
    name: '石材',
    shortName: '石',
    icon: '🪨',
    color: '#78716c',
    accentColor: '#d6d3d1',
    spriteId: 'item_stone',
    carryable: true,
    unlockEra: 1,
    sourceHint: '岩場マスを掘る / 石切り場',
    baseValue: 4,
    stackHeightPx: 5,
  },
  meat: {
    id: 'meat',
    name: '生肉',
    shortName: '肉',
    icon: '🥩',
    color: '#dc2626',
    accentColor: '#fecaca',
    spriteId: 'item_meat',
    carryable: true,
    unlockEra: 1,
    sourceHint: '雪原の獣を狩る / 狩猟小屋',
    baseValue: 5,
    stackHeightPx: 5,
  },
  fur: {
    id: 'fur',
    name: '毛皮',
    shortName: '毛皮',
    icon: '🧥',
    color: '#a16207',
    accentColor: '#fef3c7',
    spriteId: 'item_fur',
    carryable: true,
    unlockEra: 1,
    sourceHint: '雪原の獣を狩る / 狩猟小屋・なめし場',
    baseValue: 7,
    stackHeightPx: 5,
  },
  scrap: {
    id: 'scrap',
    name: '鉱石・金属材',
    shortName: '鉱石',
    icon: '⛏️',
    color: '#64748b',
    accentColor: '#cbd5e1',
    spriteId: 'item_scrap',
    carryable: true,
    unlockEra: 2,
    sourceHint: '外周の銅鉄鉱床・鉄鉱石脈・製鉄炉',
    baseValue: 6,
    stackHeightPx: 5,
  },
  ice: {
    id: 'ice',
    name: '氷河の氷晶',
    shortName: '氷晶',
    icon: '🧊',
    color: '#38bdf8',
    accentColor: '#e0f2fe',
    spriteId: 'item_ice',
    carryable: true,
    unlockEra: 4,
    sourceHint: '最外周の氷河鉱脈・氷晶プラント',
    baseValue: 12,
    stackHeightPx: 6,
  },
  cash: {
    id: 'cash',
    name: '貨幣・交易貨',
    shortName: '貨幣',
    icon: '🪙',
    color: '#22c55e',
    accentColor: '#bbf7d0',
    spriteId: 'item_cash',
    carryable: false,
    unlockEra: 2,
    sourceHint: 'Era 2 以降の市場・交易施設で獲得',
    baseValue: 1,
    stackHeightPx: 3,
  },
};

export const ITEM_LIST: readonly ItemDef[] = ITEM_IDS.map((id) => ITEMS[id]);

const ITEM_ID_SET: ReadonlySet<string> = new Set(ITEM_IDS);
const CARRY_ITEM_ID_SET: ReadonlySet<string> = new Set(CARRY_ITEM_IDS);

export const ERA_ITEM_LABELS: Readonly<Record<ItemId, Readonly<Record<EraLevel, { readonly name: string; readonly shortName: string }>>>> = {
  wood: {
    1: { name: '落ち枝・薪', shortName: '薪' },
    2: { name: '原木・ヒノキ材', shortName: '木材' },
    3: { name: '加工角材・梁', shortName: '角材' },
    4: { name: '製材・枕木', shortName: '製材' },
    5: { name: '構造合板・建材', shortName: '建材' },
    6: { name: 'バイオカーボン材', shortName: '生体材' },
  },
  stone: {
    1: { name: '黒曜石・原石', shortName: '石' },
    2: { name: '切石・大理石', shortName: '切石' },
    3: { name: '城壁石材・漆喰', shortName: '石垣' },
    4: { name: '赤レンガ・セメント', shortName: '煉瓦' },
    5: { name: '鉄筋コンクリート', shortName: '鋼泥' },
    6: { name: 'ナノセラミック装甲', shortName: 'ナノ' },
  },
  meat: {
    1: { name: '獣の生肉', shortName: '生肉' },
    2: { name: '干し肉・穀物', shortName: '兵糧' },
    3: { name: '燻製肉・黒パン', shortName: '食糧' },
    4: { name: '缶詰・洋食糧', shortName: '缶詰' },
    5: { name: '冷凍食品・弁当', shortName: '食品' },
    6: { name: '完全栄養カプセル', shortName: '栄養' },
  },
  fur: {
    1: { name: '獣の毛皮', shortName: '毛皮' },
    2: { name: '麻布・羊毛織物', shortName: '織物' },
    3: { name: '絹織物・羅紗', shortName: '羅紗' },
    4: { name: '紡績毛織・革', shortName: '毛革' },
    5: { name: '高機能防寒繊維', shortName: '防寒' },
    6: { name: '断熱メタ繊維', shortName: '断熱' },
  },
  scrap: {
    1: { name: '隕鉄・硬石', shortName: '鉱石' },
    2: { name: '青銅・玉鋼', shortName: '青銅' },
    3: { name: '鍛造鉄・鋼材', shortName: '鍛鉄' },
    4: { name: '製鉄鋼材・歯車', shortName: '鋼材' },
    5: { name: '精密合金・鉄材', shortName: '合金' },
    6: { name: '量子チタン合金', shortName: '量子' },
  },
  ice: {
    1: { name: '万年雪の氷塊', shortName: '氷塊' },
    2: { name: '霊峰の氷室氷', shortName: '氷室' },
    3: { name: '秘蔵の氷晶', shortName: '氷晶' },
    4: { name: '高純度氷結晶', shortName: '結晶' },
    5: { name: '超電導クライオ晶', shortName: '電導' },
    6: { name: '極寒ゼロポイント晶', shortName: '零晶' },
  },
  cash: {
    1: { name: '貝貨・宝玉', shortName: '宝貝' },
    2: { name: '青銅貨・デナリウス', shortName: '銅貨' },
    3: { name: '永楽通宝・金貨', shortName: '金貨' },
    4: { name: '銀貨・文明紙幣', shortName: '紙幣' },
    5: { name: 'キャッシュ・札束', shortName: '現金' },
    6: { name: 'ネオ・クレジット', shortName: '電貨' },
  },
};

export function getItemDisplayLabel(id: ItemId, era: EraLevel): { readonly name: string; readonly shortName: string } {
  return ERA_ITEM_LABELS[id][era] ?? { name: ITEMS[id].name, shortName: ITEMS[id].shortName };
}

export function createEmptyInventory(): ItemInventory {
  return { wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 0 };
}

export function getItemDef(id: ItemId): ItemDef {
  return ITEMS[id];
}

export function isItemId(value: unknown): value is ItemId {
  return typeof value === 'string' && ITEM_ID_SET.has(value);
}

export function isCarryItemId(value: unknown): value is CarryItemId {
  return typeof value === 'string' && CARRY_ITEM_ID_SET.has(value);
}
