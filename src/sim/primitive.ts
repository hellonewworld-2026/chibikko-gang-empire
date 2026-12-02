import type { AllyId } from '../data/characters';
import type { ItemCostMap, ItemId } from '../data/items';
import { PRIMITIVE_TECH_IDS } from '../data/techTree';
import { isTileUnlocked, tileToWorldCenter, worldToTile, type GridOrigin } from './grid';
import type { GameState } from './types';

export type PrimitiveChapter = 0 | 1 | 2 | 3 | 4;
export type BonfireLevel = 1 | 2 | 3 | 4 | 5;
export type TutorialStep = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface FrozenSurvivorDef {
  readonly id: string;
  readonly name: string;
  readonly allyId: AllyId;
  readonly capColor: string;
  readonly offsetTx: number;
  readonly offsetTy: number;
  /** Sector that must be unlocked before this survivor appears (null = Core Tutorial Step 1) */
  readonly requiredSectorId: string | null;
  readonly minTutorialStep: TutorialStep;
}

export interface FrozenSurvivorState {
  readonly id: string;
  readonly name: string;
  readonly allyId: AllyId;
  readonly capColor: string;
  readonly x: number;
  readonly y: number;
  readonly requiredSectorId: string | null;
  readonly minTutorialStep: TutorialStep;
  thawProgress: number; // 0..1
  rescued: boolean;
}

export interface PrimitiveProgressState {
  chapter: PrimitiveChapter;
  tutorialStep: TutorialStep;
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
  1: { wood: 32, stone: 12 },
  2: { wood: 95, stone: 60, meat: 24 },
  3: { wood: 240, stone: 185, fur: 80, meat: 90 },
  4: { wood: 480, stone: 390, fur: 175, meat: 200 },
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
  1: '第1章：焚き火と石の集落',
  2: '第2章：狩りと石器工房',
  3: '第3章：大寒波と隣の部族',
  4: '第4章：族長決戦・時代の夜明け',
};

/**
 * Survivors are strictly earned ONE AT A TIME through guided steps & sector expansion
 * (never dumped 3-at-once in the opening!).
 */
export const FROZEN_SURVIVOR_DEFS: readonly FrozenSurvivorDef[] = [
  // Tutorial Step 1: 1st lone survivor in the core camp
  { id: 'surv_1', name: 'チビタ', allyId: 'ally_pochi', capColor: '#60a5fa', offsetTx: 2, offsetTy: -1, requiredSectorId: null, minTutorialStep: 1 },
  // Tutorial Step 4: 2nd survivor uncovered when clearing East snow sector (sec_r1_e)
  { id: 'surv_2', name: 'ゴロ', allyId: 'ally_tama', capColor: '#f59e0b', offsetTx: 4, offsetTy: 1, requiredSectorId: 'sec_r1_e', minTutorialStep: 4 },
  // Step 7+: 1 survivor per newly expanded sector, gated by Tent housing cap!
  { id: 'surv_3', name: 'ハナ', allyId: 'ally_kuro', capColor: '#f472b6', offsetTx: 0, offsetTy: 4, requiredSectorId: 'sec_r1_s', minTutorialStep: 7 },
  { id: 'surv_4', name: 'ガン太', allyId: 'ally_gori', capColor: '#ef4444', offsetTx: -4, offsetTy: 0, requiredSectorId: 'sec_r1_w', minTutorialStep: 7 },
  { id: 'surv_5', name: 'キチ', allyId: 'ally_pochi', capColor: '#38bdf8', offsetTx: 0, offsetTy: -4, requiredSectorId: 'sec_r1_n', minTutorialStep: 7 },
  { id: 'surv_6', name: 'ミミ', allyId: 'ally_kuro', capColor: '#fbbf24', offsetTx: 4, offsetTy: -4, requiredSectorId: 'sec_r1_ne', minTutorialStep: 7 },
  { id: 'surv_7', name: 'トラ', allyId: 'ally_tama', capColor: '#a78bfa', offsetTx: -4, offsetTy: -4, requiredSectorId: 'sec_r1_nw', minTutorialStep: 7 },
  { id: 'surv_8', name: 'クマ', allyId: 'ally_gori', capColor: '#fb7185', offsetTx: 4, offsetTy: 4, requiredSectorId: 'sec_r1_se', minTutorialStep: 7 },
  { id: 'surv_9', name: 'シロウ', allyId: 'ally_pochi', capColor: '#2dd4bf', offsetTx: -4, offsetTy: 4, requiredSectorId: 'sec_r1_sw', minTutorialStep: 7 },
  { id: 'surv_10', name: 'テツ', allyId: 'ally_gori', capColor: '#f97316', offsetTx: 0, offsetTy: -7, requiredSectorId: 'sec_r2_n', minTutorialStep: 7 },
];

export const THAW_DURATION_SEC = 2.0;
export const FUEL_PER_WOOD = 24;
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
      requiredSectorId: def.requiredSectorId,
      minTutorialStep: def.minTutorialStep,
      thawProgress: 0,
      rescued: false,
    };
  });

  return {
    chapter: 0,
    tutorialStep: 0,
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

/** Tribe housing capacity grows only as you build Straw Tents & level up the Bonfire. */
export function getPopulationCap(state: Readonly<GameState>): number {
  let cap = 1; // Base bonfire shelter fits 1st rescued helper (Chibita)
  if (state.facilities.straw_tent_1?.built) cap += 2; // -> 3
  if (state.facilities.straw_tent_2?.built) cap += 3; // -> 6
  if (state.primitive.bonfireLevel >= 4) cap += 2; // -> 8
  if (state.primitive.bonfireLevel >= 5) cap += 2; // -> 10
  return cap;
}

export function isSurvivorVisible(
  state: Readonly<GameState>,
  surv: Readonly<FrozenSurvivorState>
): boolean {
  if (surv.rescued) return false;
  if (state.primitive.tutorialStep < surv.minTutorialStep) return false;
  if (surv.requiredSectorId && !state.grid.unlockedSectorIds.includes(surv.requiredSectorId)) {
    return false;
  }
  return true;
}

/**
 * Fog-of-snow visibility check for Era 1:
 * Keeps the opening screen completely uncluttered by hiding outer nodes/obstacles
 * until the player expands toward them!
 */
export function isWorldPosRevealed(state: Readonly<GameState>, x: number, y: number): boolean {
  if (state.hqLevel >= 2) return true;
  const { tx, ty } = worldToTile(state.grid.origin, x, y);
  if (isTileUnlocked(state.grid, tx, ty)) return true;
  // During tutorial Steps 0..3, keep strictly to the 5x5 core camp!
  if (state.primitive.tutorialStep < 4) return false;
  // From Step 4 onward, reveal a 1-tile rim around unlocked territory so players scout ahead
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (isTileUnlocked(state.grid, tx + dx, ty + dy)) return true;
    }
  }
  return false;
}

export function getBonfireFuelBurnPerSec(
  prim: Readonly<PrimitiveProgressState>,
  isBlizzard: boolean,
  hasFireCraft: boolean
): number {
  const pop = getRescuedPopulation(prim);
  const blizzardPenalty = isBlizzard ? (prim.tutorialStep < 4 ? 0.14 : 0.62) : 0;
  const raw = 0.30 + prim.bonfireLevel * 0.06 + pop * 0.035 + blizzardPenalty;
  return hasFireCraft ? raw * 0.70 : raw;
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

/** Monotonic guided tutorial step progression (0 -> 7). */
export function evaluateTutorialStep(state: Readonly<GameState>): TutorialStep {
  const prim = state.primitive;
  let step = prim.tutorialStep;
  const rescued = getRescuedPopulation(prim);

  if (step === 0 && prim.openingWoodStoked >= 3) step = 1;
  if (step === 1 && rescued >= 1) step = 2;
  if (step === 2 && state.facilities.straw_tent_1.built) step = 3;
  if (step === 3 && state.facilities.branch_camp.built) step = 4;
  if (step === 4 && state.grid.unlockedSectorIds.includes('sec_r1_e')) step = 5;
  if (step === 5 && state.facilities.stone_quarry.built) step = 6;
  if (step === 6 && prim.bonfireLevel >= 2) step = 7;
  return step;
}

/** Evaluates whether Era 1 should advance to the next chapter (monotonically 0 -> 4). */
export function evaluatePrimitiveChapter(state: Readonly<GameState>): PrimitiveChapter {
  const prim = state.primitive;
  const pop = getRescuedPopulation(prim);
  const sectors = state.grid.unlockedSectorIds.length;
  let ch = prim.chapter;

  // Ch 0 -> Ch 1 once East sector is cleared (or tent + branch camp ready)
  if (ch === 0 && prim.tutorialStep >= 4) {
    ch = 1;
  }
  // Ch 1 -> Ch 2 once Bonfire Lv.2 + Stone Workshop built + 3 sectors
  if (
    ch === 1 &&
    prim.tutorialStep >= 7 &&
    prim.bonfireLevel >= 2 &&
    sectors >= 3 &&
    state.facilities.stone_workshop.built
  ) {
    ch = 2;
  }
  // Ch 2 -> Ch 3 once Pop >= 5, Bonfire Lv.3, Stone Tools researched, Hunter Lodge built
  if (
    ch === 2 &&
    pop >= 5 &&
    prim.bonfireLevel >= 3 &&
    state.unlockedTechIds.includes('stone_tools') &&
    state.facilities.hunter_lodge.built
  ) {
    ch = 3;
  }
  // Ch 3 -> Ch 4 once Bonfire Lv.4, Tannery & Watch Tower built, 3 raids repelled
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
