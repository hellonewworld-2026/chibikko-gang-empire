export const ITEM_IDS = ['wood', 'scrap', 'ice', 'cash'] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export const CARRY_ITEM_IDS = ['wood', 'scrap', 'ice'] as const;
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
  readonly spriteId: `item_${ItemId}`;
  readonly carryable: boolean;
  /** Base cash value per unit (used for commerce surplus cash-out & scoring) */
  readonly baseValue: number;
  /** Vertical spacing in px when rendered in the 2.5D backpack stack */
  readonly stackHeightPx: number;
}

export const ITEMS: Readonly<Record<ItemId, ItemDef>> = {
  wood: {
    id: 'wood',
    name: '廃材',
    shortName: '廃材',
    icon: '🪵',
    color: '#d97706',
    accentColor: '#fde68a',
    spriteId: 'item_wood',
    carryable: true,
    baseValue: 2,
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
    baseValue: 12,
    stackHeightPx: 6,
  },
  cash: {
    id: 'cash',
    name: 'キャッシュ',
    shortName: '現金',
    icon: '💵',
    color: '#22c55e',
    accentColor: '#bbf7d0',
    spriteId: 'item_cash',
    carryable: false,
    baseValue: 1,
    stackHeightPx: 3,
  },
};

export const ITEM_LIST: readonly ItemDef[] = ITEM_IDS.map((id) => ITEMS[id]);

const ITEM_ID_SET: ReadonlySet<string> = new Set(ITEM_IDS);
const CARRY_ITEM_ID_SET: ReadonlySet<string> = new Set(CARRY_ITEM_IDS);

export function createEmptyInventory(): ItemInventory {
  return { wood: 0, scrap: 0, ice: 0, cash: 0 };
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
