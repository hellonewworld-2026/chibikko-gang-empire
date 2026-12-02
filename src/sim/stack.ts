import type { CarryItemId, ItemId, ItemInventory } from '../data/items';

/** Maximum number of visual tokens shown swaying on the Boss's 2.5D backpack (purely cosmetic). */
export const COSMETIC_BACKPACK_CAP = 8;

export function countItemInStack(stack: readonly CarryItemId[], item: CarryItemId): number {
  let count = 0;
  for (let i = 0; i < stack.length; i++) {
    if (stack[i] === item) count += 1;
  }
  return count;
}

/**
 * Single source of truth for player resources: `inventory` holds all gathered items directly
 * with unlimited capacity, while `player.carriedStack` is a purely cosmetic backpack trail.
 */
export function getTotalItemCount(
  inventory: Readonly<ItemInventory>,
  _stack: readonly CarryItemId[],
  item: ItemId
): number {
  return inventory[item];
}

export function pushToStack(
  stack: CarryItemId[],
  item: CarryItemId,
  maxCarry: number
): boolean {
  if (stack.length >= maxCarry) return false;
  stack.push(item);
  return true;
}

/**
 * Unlimited-carry direct storage: adds `amount` immediately to `inventory[item]` and
 * appends up to 3 visual tokens to the cosmetic backpack trail (capped at COSMETIC_BACKPACK_CAP).
 */
export function addDirectToInventory(
  cosmeticStack: CarryItemId[],
  inventory: ItemInventory,
  item: CarryItemId,
  amount: number
): number {
  const safeAmt = Math.max(0, Math.floor(amount));
  if (safeAmt <= 0) return 0;
  inventory[item] += safeAmt;
  const visualCount = Math.min(3, safeAmt);
  for (let i = 0; i < visualCount; i++) {
    cosmeticStack.push(item);
  }
  while (cosmeticStack.length > COSMETIC_BACKPACK_CAP) {
    cosmeticStack.shift();
  }
  return safeAmt;
}

/**
 * Backward-compatible helper retained for henchmen & legacy callers.
 */
export function addCarriedOrStash(
  stack: CarryItemId[],
  inventory: ItemInventory,
  item: CarryItemId,
  amount: number,
  maxCarry: number
): { toBack: number; toStash: number } {
  let toBack = 0;
  let toStash = 0;
  const safeAmt = Math.max(0, Math.floor(amount));
  for (let i = 0; i < safeAmt; i++) {
    if (stack.length < maxCarry) {
      stack.push(item);
      toBack += 1;
    } else {
      inventory[item] += 1;
      toStash += 1;
    }
  }
  return { toBack, toStash };
}

/**
 * Removes the top-most occurrence of `item` from a stack.
 */
export function popItemFromStack(stack: CarryItemId[], item: CarryItemId): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i] === item) {
      stack.splice(i, 1);
      return true;
    }
  }
  return false;
}

/**
 * Consumes `amount` of `item` directly from unified `inventory` and pops at most one
 * matching cosmetic icon from the Boss's backpack trail for visual feedback.
 */
export function consumeItem(
  cosmeticStack: CarryItemId[],
  inventory: ItemInventory,
  item: ItemId,
  amount = 1
): number {
  const target = Math.max(0, Math.floor(amount));
  if (target === 0) return 0;

  const available = inventory[item];
  const consumed = Math.min(available, target);
  if (consumed <= 0) return 0;

  inventory[item] -= consumed;
  if (item !== 'cash') {
    popItemFromStack(cosmeticStack, item);
  }
  return consumed;
}

export function stashAllCarried(
  stack: CarryItemId[],
  inventory: ItemInventory
): Record<CarryItemId, number> {
  const moved: Record<CarryItemId, number> = { wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0 };
  while (stack.length > 0) {
    const item = stack.pop()!;
    inventory[item] += 1;
    moved[item] += 1;
  }
  return moved;
}

/**
 * Drops a fraction (default 50%) of carried items from the top of a stack.
 */
export function dropStackFractionOnFaint(
  stack: CarryItemId[],
  fraction = 0.5
): CarryItemId[] {
  const clamped = Math.max(0, Math.min(1, fraction));
  const dropCount = Math.floor(stack.length * clamped);
  if (dropCount <= 0) return [];
  return stack.splice(stack.length - dropCount, dropCount);
}
