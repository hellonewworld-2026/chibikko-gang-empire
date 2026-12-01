import type { AllyId } from '../data/characters';
import type { ItemCostMap, ItemId } from '../data/items';
import { PRIMITIVE_TECH_IDS } from '../data/techTree';
import { tileToWorldCenter, type GridOrigin } from './grid';
import type { GameState } from './types';

export type PrimitiveChapter = 0 | 1 | 2 | 3 | 4;
export type BonfireLevel = 1 | 2 | 3 | 4 | 5;

export interface FrozenSurvivorDef {
  readonly id: string;
  readonly name: string;
  readonly allyId: AllyId;
  readonly capColor: string;
  readonly offsetTx: number;
  readonly offsetTy: number;
  readonly minChapter: PrimitiveChapter;
}

export interface FrozenSurvivorState {
  readonly id: string;
  readonly name: string;
  readonly allyId: AllyId;
  readonly capColor: string;
  readonly x: number;
  readonly y: number;
  readonly minChapter: PrimitiveChapter;
  thawProgress: number; // 0..1
  rescued: boolean;
}

export interface PrimitiveProgressState {
  chapter: PrimitiveChapter;
  bonfireLevel: BonfireLevel;
  bonfireFuel: number; // 0..100
  bonfirePaid: Partial<Record<ItemId, number>>;
  openingWoodStoked: number;
  raidsRepelled: number;
  coldSnapSurvived: boolean;
  chieftainDefeated: boolean;
  survivors: FrozenSurvivorState[];
}

export interface Era2RequirementStatus {
  readonly bonfireOk: boolean;
  readonly populationOk: boolean;
  readonly sectorsOk: boolean;
  readonly techsOk: boolean;
  readonly chieftainOk: boolean;
  readonly allMet: boolean;
  readonly bonfireLevel: number;
  readonly population: number;
  readonly sectors: number;
  readonly primitiveTechs: number;
}

export const BONFIRE_UPGRADE_COSTS: Readonly<Record<1 | 2 | 3 | 4, ItemCostMap>> = {
  1: { wood: 45, stone: 14 },
  2: { wood: 145, stone: 70, meat: 28 },
  3: { wood: 340, stone: 200, fur: 80, meat: 90 },
  4: { wood: 640, stone: 410, fur: 175, meat: 205 },
};

export const BONFIRE_HEAT_TILES: Readonly<Record<BonfireLevel, number>> = {
  1: 2.7,
  2: 3.5,
  3: 4.4,
  4: 5.3,
  5: 6.4,
};

export const CHAPTER_TITLES: Readonly<Record<PrimitiveChapter, string>> = {
  0: '第0章：消えかけの焚き火',
  1: '第1章：焚き火の集落',
  2: '第2章：狩りと石器',
  3: '第3章：大寒波と隣の部族',
  4: '第4章：族長決戦・時代の夜明け',
};

export const FROZEN_SURVIVOR_DEFS: readonly FrozenSurvivorDef[] = [
  // Chapter 0 — 3 freezing survivors right at the edge of the starting 5x5 territory
  { id: 'surv_1', name: 'チビタ', allyId: 'ally_pochi', capColor: '#60a5fa', offsetTx: 2, offsetTy: -1, minChapter: 0 },
  { id: 'surv_2', name: 'ゴロ', allyId: 'ally_tama', capColor: '#f59e0b', offsetTx: -2, offsetTy: -1, minChapter: 0 },
  { id: 'surv_3', name: 'ハナ', allyId: 'ally_kuro', capColor: '#f472b6', offsetTx: 1, offsetTy: 2, minChapter: 0 },
  // Ring 1 — 5 discoverable survivors in surrounding snow sectors
  { id: 'surv_4', name: 'ガン太', allyId: 'ally_gori', capColor: '#ef4444', offsetTx: 4, offsetTy: 0, minChapter: 1 },
  { id: 'surv_5', name: 'キチ', allyId: 'ally_pochi', capColor: '#38bdf8', offsetTx: -4, offsetTy: 0, minChapter: 1 },
  { id: 'surv_6', name: 'ミミ', allyId: 'ally_tama', capColor: '#fbbf24', offsetTx: 0, offsetTy: -4, minChapter: 1 },
  { id: 'surv_7', name: 'トラ', allyId: 'ally_kuro', capColor: '#a78bfa', offsetTx: 0, offsetTy: 4, minChapter: 2 },
  { id: 'surv_8', name: 'クマ', allyId: 'ally_gori', capColor: '#fb7185', offsetTx: 4, offsetTy: -4, minChapter: 2 },
  // Ring 2 — 2 deep frontier survivors
  { id: 'surv_9', name: 'シロウ', allyId: 'ally_pochi', capColor: '#2dd4bf', offsetTx: -4, offsetTy: 4, minChapter: 3 },
  { id: 'surv_10', name: 'テツ', allyId: 'ally_gori', capColor: '#f97316', offsetTx: 0, offsetTy: -7, minChapter: 3 },
];

export const THAW_DURATION_SEC = 2.0;
export const FUEL_PER_WOOD = 22;
export const ERA2_MIN_BONFIRE = 5;
export const ERA2_MIN_POP = 8;
export const ERA2_MIN_SECTORS = 8;

export function createInitialPrimitiveState(origin: GridOrigin): PrimitiveProgressState {
  const survivors: FrozenSurvivorState[] = FROZEN_SURVIVOR_DEFS.map((def) => {
    const pos = tileToWorldCenter(origin, origin.hqTileX + def.offsetTx, origin.hqTileY + def.offsetTy);
    return {
      id: def.id,
      name: def.name,
      allyId: def.allyId,
      capColor: def.capColor,
      x: pos.x,
      y: pos.y,
      minChapter: def.minChapter,
      thawProgress: 0,
      rescued: false,
    };
  });

  return {
    chapter: 0,
    bonfireLevel: 1,
    bonfireFuel: 28, // Starts low in a raging blizzard!
    bonfirePaid: {},
    openingWoodStoked: 0,
    raidsRepelled: 0,
    coldSnapSurvived: false,
    chieftainDefeated: false,
    survivors,
  };
}

export function getRescuedPopulation(prim: Readonly<PrimitiveProgressState>): number {
  let count = 0;
  for (const s of prim.survivors) {
    if (s.rescued) count += 1;
  }
  return count;
}

export function getBonfireFuelBurnPerSec(
  prim: Readonly<PrimitiveProgressState>,
  isBlizzard: boolean,
  hasFireCraft: boolean
): number {
  const pop = getRescuedPopulation(prim);
  // Chapter 0 uses gentler opening snow burn so players can stoke 3 logs + build first tent in ~2 min
  const blizzardPenalty = isBlizzard ? (prim.chapter === 0 ? 0.25 : 0.95) : 0;
  const raw = 0.48 + prim.bonfireLevel * 0.09 + pop * 0.05 + blizzardPenalty;
  return hasFireCraft ? raw * 0.72 : raw;
}

export function getBonfireHeatIntensity(prim: Readonly<PrimitiveProgressState>): number {
  if (prim.bonfireFuel <= 0) return 0.12;
  if (prim.bonfireFuel < 20) return 0.45 + (prim.bonfireFuel / 20) * 0.4;
  return 1;
}

export function getBonfireUpgradeCost(level: BonfireLevel): ItemCostMap | null {
  if (level === 5) return null;
  return BONFIRE_UPGRADE_COSTS[level];
}

export function checkEra2Requirements(state: Readonly<GameState>): Era2RequirementStatus {
  const prim = state.primitive;
  const population = getRescuedPopulation(prim);
  const sectors = state.grid.unlockedSectorIds.length;
  const primitiveTechs = PRIMITIVE_TECH_IDS.filter((id) => state.unlockedTechIds.includes(id)).length;

  const bonfireOk = prim.bonfireLevel >= ERA2_MIN_BONFIRE;
  const populationOk = population >= ERA2_MIN_POP;
  const sectorsOk = sectors >= ERA2_MIN_SECTORS;
  const techsOk = primitiveTechs >= PRIMITIVE_TECH_IDS.length;
  const chieftainOk = prim.chieftainDefeated;

  return {
    bonfireOk,
    populationOk,
    sectorsOk,
    techsOk,
    chieftainOk,
    allMet: bonfireOk && populationOk && sectorsOk && techsOk && chieftainOk,
    bonfireLevel: prim.bonfireLevel,
    population,
    sectors,
    primitiveTechs,
  };
}

/** Evaluates whether Era 1 should advance to the next chapter (monotonically 0 -> 4). */
export function evaluatePrimitiveChapter(state: Readonly<GameState>): PrimitiveChapter {
  const prim = state.primitive;
  const pop = getRescuedPopulation(prim);
  const sectors = state.grid.unlockedSectorIds.length;
  let ch = prim.chapter;

  if (
    ch === 0 &&
    prim.openingWoodStoked >= 3 &&
    pop >= 2 &&
    state.facilities.straw_tent_1.built
  ) {
    ch = 1;
  }
  if (
    ch === 1 &&
    sectors >= 3 &&
    prim.bonfireLevel >= 2 &&
    state.facilities.branch_camp.built &&
    state.facilities.stone_quarry.built
  ) {
    ch = 2;
  }
  if (
    ch === 2 &&
    pop >= 5 &&
    prim.bonfireLevel >= 3 &&
    state.unlockedTechIds.includes('stone_tools') &&
    state.facilities.hunter_lodge.built
  ) {
    ch = 3;
  }
  if (
    ch === 3 &&
    prim.bonfireLevel >= 4 &&
    state.facilities.tannery.built &&
    state.facilities.watch_tower.built &&
    prim.raidsRepelled >= 3
  ) {
    ch = 4;
  }
  return ch;
}
