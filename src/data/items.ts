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
  readonly spriteId: 'item_wood' | 'item_scrap' | 'item_ice' | 'item_cash';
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
    sourceHint: '落ち枝・立木を拾う / 枝拾い小屋',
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
    spriteId: 'item_scrap',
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
    icon: '🍖',
    color: '#dc2626',
    accentColor: '#fecaca',
    spriteId: 'item_wood',
    carryable: true,
    unlockEra: 1,
    sourceHint: '獣の巣で狩る / 狩猟小屋',
    baseValue: 5,
    stackHeightPx: 5,
  },
  fur: {
    id: 'fur',
    name: '毛皮',
    shortName: '毛皮',
    icon: '🦴',
    color: '#a16207',
    accentColor: '#fef3c7',
    spriteId: 'item_wood',
    carryable: true,
    unlockEra: 1,
    sourceHint: '獣の巣で狩る / 狩猟小屋',
    baseValue: 7,
    stackHeightPx: 5,
  },
  scrap: {
    id: 'scrap',
    name: '鉄スクラップ',
    shortName: '鉄材',
    icon: '🔩',
    color: '#64748b',
    accentColor: '#cbd5e1',
    spriteId: 'item_scrap',
    carryable: true,
    unlockEra: 2,
    sourceHint: '外周の鉄材パレット・凍結コンテナ',
    baseValue: 6,
    stackHeightPx: 5,
  },
  ice: {
    id: 'ice',
    name: '極寒クリスタル氷',
    shortName: '氷塊',
    icon: '🧊',
    color: '#38bdf8',
    accentColor: '#e0f2fe',
    spriteId: 'item_ice',
    carryable: true,
    unlockEra: 4,
    sourceHint: '最外周の凍結コンテナ・氷原',
    baseValue: 12,
    stackHeightPx: 6,
  },
  cash: {
    id: 'cash',
    name: '交易貨',
    shortName: '交易貨',
    icon: '💵',
    color: '#22c55e',
    accentColor: '#bbf7d0',
    spriteId: 'item_cash',
    carryable: false,
    unlockEra: 2,
    sourceHint: 'Era 2 以降の交易・店舗で獲得',
    baseValue: 1,
    stackHeightPx: 3,
  },
};

export const ITEM_LIST: readonly ItemDef[] = ITEM_IDS.map((id) => ITEMS[id]);

const ITEM_ID_SET: ReadonlySet<string> = new Set(ITEM_IDS);
const CARRY_ITEM_ID_SET: ReadonlySet<string> = new Set(CARRY_ITEM_IDS);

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
