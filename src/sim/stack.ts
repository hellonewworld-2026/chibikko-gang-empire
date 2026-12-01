import type { CarryItemId, ItemId, ItemInventory } from '../data/items';

export function countItemInStack(stack: readonly CarryItemId[], item: CarryItemId): number {
  let count = 0;
  for (let i = 0; i < stack.length; i++) {
    if (stack[i] === item) count += 1;
  }
  return count;
}

export function getTotalItemCount(
  inventory: Readonly<ItemInventory>,
  stack: readonly CarryItemId[],
  item: ItemId
): number {
  if (item === 'cash') {
    return inventory.cash;
  }
  return inventory[item] + countItemInStack(stack, item);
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
 * Removes the top-most occurrence of `item` from the backpack stack.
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
 * Consumes `amount` of `item` prioritizing backpack stack first, then HQ inventory.
 */
export function consumeItem(
  stack: CarryItemId[],
  inventory: ItemInventory,
  item: ItemId,
  amount = 1
): number {
  const target = Math.max(0, Math.floor(amount));
  if (target === 0) return 0;

  if (item === 'cash') {
    const pay = Math.min(inventory.cash, target);
    inventory.cash -= pay;
    return pay;
  }

  let consumed = 0;
  while (consumed < target && popItemFromStack(stack, item)) {
    consumed += 1;
  }
  if (consumed < target && inventory[item] > 0) {
    const fromStash = Math.min(inventory[item], target - consumed);
    inventory[item] -= fromStash;
    consumed += fromStash;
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
 * Drops a fraction (default 50%) of carried items from the top of the stack upon fainting.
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
