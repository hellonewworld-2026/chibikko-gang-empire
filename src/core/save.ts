import type { EmpirePath } from '../data/doctrines';
import type { CarryItemId, ItemId } from '../data/items';
import type { EraLevel, FacilityId } from '../data/stages/types';
import type { TechId } from '../data/techTree';
import type { TowerBranch, TowerLevel } from '../data/towers';
import type { UpgradeKey } from '../data/upgrades';

export const SAVE_KEY_V3 = 'chibikko_gang_empire_save_v3';
export const SAVE_KEY_V2 = 'chibikko_gang_empire_save_v2';
export const LEGACY_SAVE_KEY_V1 = 'chibikko_gang_empire_save_v1';
export const DEFAULT_STAGE_ID = 'stage1_snowlot';

const BASE_V1_MAX_CARRY = 14;
const CARRY_PER_UPGRADE = 6;
const MAX_UPGRADE_LEVEL = 8;
const MAX_SAFE_CARRIED_STACK = 200;
const DAY_CYCLE_DURATION = 150;
const DEFAULT_HP = 100;
const MAX_SAFE_HP = 10000;
const MAX_WARMTH = 100;
const MAX_FEVER_METER = 100;

const VALID_ITEM_IDS: readonly ItemId[] = [
  'wood',
  'stone',
  'meat',
  'fur',
  'scrap',
  'ice',
  'cash',
] as const;
const VALID_CARRY_ITEM_IDS: readonly CarryItemId[] = [
  'wood',
  'stone',
  'meat',
  'fur',
  'scrap',
  'ice',
] as const;
const VALID_EMPIRE_PATHS: readonly EmpirePath[] = [
  'commerce',
  'combat',
  'industry',
  'science',
  'culture',
] as const;
const VALID_UPGRADE_KEYS: readonly UpgradeKey[] = ['speed', 'carry', 'power', 'income'] as const;
const VALID_TECH_IDS: readonly TechId[] = [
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
const VALID_FACILITY_IDS: readonly FacilityId[] = [
  'straw_tent_1',
  'branch_camp',
  'straw_tent_2',
  'stone_quarry',
  'hunter_lodge',
  'cooking_hearth',
  'stone_workshop',
  'tannery',
  'watch_tower',
  'ancestral_totem',
  'lemonade_stand',
  'wood_shed',
  'henchman_1',
  'scrap_smithy',
  'pizza_stand',
  'turret_west',
  'arcade_corner',
  'henchman_2',
  'bodyguard_post',
  'soda_factory',
  'turret_east',
  'henchman_3',
  'gold_vault',
  'scrap_recycler',
  'neon_arcade_plaza',
  'cryo_extractor',
  'cryo_refinery',
  'cyber_data_center',
  'laser_turret_north',
  'quantum_fabricator',
  'neo_stock_exchange',
  'orbital_beacon',
] as const;

const ITEM_ID_SET: ReadonlySet<string> = new Set(VALID_ITEM_IDS);
const CARRY_ITEM_ID_SET: ReadonlySet<string> = new Set(VALID_CARRY_ITEM_IDS);
const EMPIRE_PATH_SET: ReadonlySet<string> = new Set(VALID_EMPIRE_PATHS);
const TECH_ID_SET: ReadonlySet<string> = new Set(VALID_TECH_IDS);
const FACILITY_ID_SET: ReadonlySet<string> = new Set(VALID_FACILITY_IDS);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SavedEmpirePerk {
  tier: 1 | 2 | 3;
  path: EmpirePath;
}

export interface SavedEmpireState {
  scores: Record<EmpirePath, number>;
  chosenPerks: SavedEmpirePerk[];
  dominantPath: EmpirePath | null;
}

export interface SavedFacilityState {
  built: boolean;
  eraTier?: EraLevel;
  towerBranch?: TowerBranch | null;
  towerLevel?: TowerLevel;
  damaged?: boolean;
  paid: Partial<Record<ItemId, number>>;
  pendingCash: number;
  pendingWood: number;
}

export interface SavedCustomPlacement {
  dtx: number;
  dty: number;
  w: number;
  h: number;
}

export interface SavedPrimitiveState {
  chapter: 0 | 1 | 2 | 3 | 4;
  tutorialStep?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  bonfireLevel: 1 | 2 | 3 | 4 | 5;
  bonfireFuel: number;
  bonfirePaid: Partial<Record<ItemId, number>>;
  openingWoodStoked: number;
  raidsRepelled: number;
  coldSnapSurvived: boolean;
  chieftainDefeated: boolean;
  rescuedSurvivorIds: string[];
}

export interface SaveSchemaV2 {
  schemaVersion: 2;
  activeStageId: string;
  inventory: Record<ItemId, number>;
  carriedStack: CarryItemId[];
  hp: number;
  warmth: number;
  upgrades: Record<UpgradeKey, number>;
  unlockedTechIds: TechId[];
  hqLevel: EraLevel;
  hqPaid: Partial<Record<ItemId, number>>;
  eraBossRetreatedEra?: EraLevel | null;
  clearedObstacleIds: string[];
  unlockedSectorIds?: string[];
  sectorPaid?: Record<string, Partial<Record<ItemId, number>>>;
  customPlacements?: Record<string, SavedCustomPlacement>;
  primitive?: SavedPrimitiveState;
  empire: SavedEmpireState;
  dayTime: number;
  feverMeter: number;
  facilities: Record<string, SavedFacilityState>;
  crewAssignments?: Record<string, string>;
  recruitedCrewCount?: number;
  totalCashEarned: number;
  victoryShown: boolean;
  endlessMode: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function sanitizeNonNegFloat(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, value);
}

function sanitizeClampedInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function sanitizeClampedFloat(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function sanitizePartialItemRecord(value: unknown): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = {};
  if (!isRecord(value)) return out;
  for (const [key, rawAmount] of Object.entries(value)) {
    if (!ITEM_ID_SET.has(key)) continue;
    out[key as ItemId] = sanitizeNonNegInt(rawAmount, 0);
  }
  return out;
}

function isCarryItemId(value: unknown): value is CarryItemId {
  return typeof value === 'string' && CARRY_ITEM_ID_SET.has(value);
}

function isEmpirePath(value: unknown): value is EmpirePath {
  return typeof value === 'string' && EMPIRE_PATH_SET.has(value);
}

function isTechId(value: unknown): value is TechId {
  return typeof value === 'string' && TECH_ID_SET.has(value);
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function createDefaultSaveV2(): SaveSchemaV2 {
  return {
    schemaVersion: 2,
    activeStageId: DEFAULT_STAGE_ID,
    inventory: {
      wood: 0,
      stone: 0,
      meat: 0,
      fur: 0,
      scrap: 0,
      ice: 0,
      cash: 0,
    },
    carriedStack: [],
    hp: DEFAULT_HP,
    warmth: MAX_WARMTH,
    upgrades: {
      speed: 0,
      carry: 0,
      power: 0,
      income: 0,
    },
    unlockedTechIds: [],
    hqLevel: 1,
    hqPaid: {},
    clearedObstacleIds: [],
    empire: {
      scores: {
        commerce: 0,
        combat: 0,
        industry: 0,
        science: 0,
        culture: 0,
      },
      chosenPerks: [],
      dominantPath: null,
    },
    dayTime: 0,
    feverMeter: 0,
    facilities: {},
    totalCashEarned: 0,
    victoryShown: false,
    endlessMode: false,
  };
}

export function sanitizeSaveV2(raw: unknown): SaveSchemaV2 {
  const base = createDefaultSaveV2();
  if (!isRecord(raw)) return base;

  const activeStageId =
    typeof raw['activeStageId'] === 'string' && raw['activeStageId'].trim().length > 0
      ? raw['activeStageId'].trim()
      : DEFAULT_STAGE_ID;

  const inventory: Record<ItemId, number> = { ...base.inventory };
  if (isRecord(raw['inventory'])) {
    for (const itemId of VALID_ITEM_IDS) {
      inventory[itemId] = sanitizeNonNegInt(raw['inventory'][itemId], 0);
    }
  }

  const carriedStack: CarryItemId[] = [];
  if (Array.isArray(raw['carriedStack'])) {
    for (const entry of raw['carriedStack']) {
      if (!isCarryItemId(entry)) continue;
      if (carriedStack.length < MAX_SAFE_CARRIED_STACK) {
        carriedStack.push(entry);
      } else {
        inventory[entry] += 1;
      }
    }
  }

  const upgrades: Record<UpgradeKey, number> = { ...base.upgrades };
  if (isRecord(raw['upgrades'])) {
    for (const key of VALID_UPGRADE_KEYS) {
      upgrades[key] = sanitizeClampedInt(raw['upgrades'][key], 0, MAX_UPGRADE_LEVEL, 0);
    }
  }

  const unlockedTechIds: TechId[] = [];
  const seenTech = new Set<TechId>();
  if (Array.isArray(raw['unlockedTechIds'])) {
    for (const entry of raw['unlockedTechIds']) {
      if (isTechId(entry) && !seenTech.has(entry)) {
        seenTech.add(entry);
        unlockedTechIds.push(entry);
      }
    }
  }

  const clearedObstacleIds: string[] = [];
  const seenObstacles = new Set<string>();
  if (Array.isArray(raw['clearedObstacleIds'])) {
    for (const entry of raw['clearedObstacleIds']) {
      if (typeof entry === 'string' && entry.length > 0 && !seenObstacles.has(entry)) {
        seenObstacles.add(entry);
        clearedObstacleIds.push(entry);
      }
    }
  }

  const empire: SavedEmpireState = {
    scores: { ...base.empire.scores },
    chosenPerks: [],
    dominantPath: null,
  };
  if (isRecord(raw['empire'])) {
    const rawScores = raw['empire']['scores'];
    if (isRecord(rawScores)) {
      for (const path of VALID_EMPIRE_PATHS) {
        empire.scores[path] = sanitizeNonNegFloat(rawScores[path], 0);
      }
    }
    const rawPerks = raw['empire']['chosenPerks'];
    if (Array.isArray(rawPerks)) {
      const seenTiers = new Set<number>();
      for (const perk of rawPerks) {
        if (!isRecord(perk)) continue;
        const tier = perk['tier'];
        const path = perk['path'];
        if ((tier === 1 || tier === 2 || tier === 3) && isEmpirePath(path) && !seenTiers.has(tier)) {
          seenTiers.add(tier);
          empire.chosenPerks.push({ tier, path });
        }
      }
    }
    const rawDom = raw['empire']['dominantPath'];
    empire.dominantPath = isEmpirePath(rawDom) ? rawDom : null;
  }

  const facilities: Record<string, SavedFacilityState> = {};
  if (isRecord(raw['facilities'])) {
    for (const [facilityId, rawFacility] of Object.entries(raw['facilities'])) {
      if (!FACILITY_ID_SET.has(facilityId) || !isRecord(rawFacility)) continue;
      const facEntry: SavedFacilityState = {
        built: Boolean(rawFacility['built']),
        paid: sanitizePartialItemRecord(rawFacility['paid']),
        pendingCash: sanitizeNonNegFloat(rawFacility['pendingCash'], 0),
        pendingWood: sanitizeNonNegFloat(rawFacility['pendingWood'], 0),
      };
      if (rawFacility['eraTier'] !== undefined) {
        facEntry.eraTier = sanitizeClampedInt(rawFacility['eraTier'], 1, 6, 1) as EraLevel;
      }
      const rawBranch = rawFacility['towerBranch'];
      if (rawBranch === 'rapid' || rawBranch === 'frost' || rawBranch === 'sniper') {
        facEntry.towerBranch = rawBranch;
      }
      if (rawFacility['towerLevel'] !== undefined) {
        facEntry.towerLevel = sanitizeClampedInt(rawFacility['towerLevel'], 1, 3, 1) as TowerLevel;
      }
      if (rawFacility['damaged'] === true && facEntry.built) {
        facEntry.damaged = true;
      }
      facilities[facilityId] = facEntry;
    }
  }

  const rawDayTime = sanitizeNonNegFloat(raw['dayTime'], 0);
  const dayTime = rawDayTime % DAY_CYCLE_DURATION;

  const unlockedSectorIds: string[] = [];
  const seenSectors = new Set<string>();
  if (Array.isArray(raw['unlockedSectorIds'])) {
    for (const entry of raw['unlockedSectorIds']) {
      if (typeof entry === 'string' && entry.length > 0 && !seenSectors.has(entry)) {
        seenSectors.add(entry);
        unlockedSectorIds.push(entry);
      }
    }
  }

  const sectorPaid: Record<string, Partial<Record<ItemId, number>>> = {};
  if (isRecord(raw['sectorPaid'])) {
    for (const [secId, rawPaid] of Object.entries(raw['sectorPaid'])) {
      if (secId.length > 0 && isRecord(rawPaid)) {
        sectorPaid[secId] = sanitizePartialItemRecord(rawPaid);
      }
    }
  }

  let primitive: SavedPrimitiveState | undefined;
  if (isRecord(raw['primitive'])) {
    const rp = raw['primitive'];
    const rescuedIds: string[] = [];
    const seenRescued = new Set<string>();
    if (Array.isArray(rp['rescuedSurvivorIds'])) {
      for (const s of rp['rescuedSurvivorIds']) {
        if (typeof s === 'string' && s.length > 0 && !seenRescued.has(s)) {
          seenRescued.add(s);
          rescuedIds.push(s);
        }
      }
    }
    primitive = {
      chapter: sanitizeClampedInt(rp['chapter'], 0, 4, 0) as 0 | 1 | 2 | 3 | 4,
      tutorialStep: sanitizeClampedInt(rp['tutorialStep'], 0, 7, 0) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
      bonfireLevel: sanitizeClampedInt(rp['bonfireLevel'], 1, 5, 1) as 1 | 2 | 3 | 4 | 5,
      bonfireFuel: sanitizeClampedFloat(rp['bonfireFuel'], 0, 100, 28),
      bonfirePaid: sanitizePartialItemRecord(rp['bonfirePaid']),
      openingWoodStoked: sanitizeNonNegInt(rp['openingWoodStoked'], 0),
      raidsRepelled: sanitizeNonNegInt(rp['raidsRepelled'], 0),
      coldSnapSurvived: Boolean(rp['coldSnapSurvived']),
      chieftainDefeated: Boolean(rp['chieftainDefeated']),
      rescuedSurvivorIds: rescuedIds,
    };
  }

  const crewAssignments: Record<string, string> = {};
  if (isRecord(raw['crewAssignments'])) {
    for (const [crewId, rawVal] of Object.entries(raw['crewAssignments'])) {
      if (typeof crewId !== 'string' || crewId.length === 0 || typeof rawVal !== 'string') continue;
      if (rawVal === 'auto' || rawVal === 'gather') {
        crewAssignments[crewId] = 'gather';
      } else if (rawVal === 'guard' || rawVal === 'defend') {
        crewAssignments[crewId] = 'defend';
      } else if (rawVal === 'develop_hq') {
        crewAssignments[crewId] = 'develop_hq';
      } else if (rawVal.startsWith('build:')) {
        const fid = rawVal.slice('build:'.length);
        if (FACILITY_ID_SET.has(fid)) {
          crewAssignments[crewId] = rawVal;
        }
      } else if (rawVal.startsWith('operate:')) {
        const fid = rawVal.slice('operate:'.length);
        if (FACILITY_ID_SET.has(fid)) {
          crewAssignments[crewId] = rawVal;
        }
      }
    }
  }
  const recruitedCrewCount = sanitizeClampedInt(raw['recruitedCrewCount'], 0, 30, 0);

  const customPlacements: Record<string, SavedCustomPlacement> = {};
  if (isRecord(raw['customPlacements'])) {
    for (const [fid, rawCp] of Object.entries(raw['customPlacements'])) {
      if (!FACILITY_ID_SET.has(fid) || !isRecord(rawCp)) continue;
      const dtx = sanitizeClampedInt(rawCp['dtx'], -22, 22, Number.NaN);
      const dty = sanitizeClampedInt(rawCp['dty'], -22, 22, Number.NaN);
      if (!Number.isFinite(dtx) || !Number.isFinite(dty)) continue;
      customPlacements[fid] = {
        dtx,
        dty,
        w: sanitizeClampedInt(rawCp['w'], 1, 4, 2),
        h: sanitizeClampedInt(rawCp['h'], 1, 4, 2),
      };
    }
  }

  const rawBossEra = raw['eraBossRetreatedEra'];
  const eraBossRetreatedEra =
    typeof rawBossEra === 'number' && Number.isFinite(rawBossEra) && rawBossEra >= 2 && rawBossEra <= 6
      ? (Math.floor(rawBossEra) as EraLevel)
      : null;

  return {
    schemaVersion: 2,
    activeStageId,
    inventory,
    carriedStack,
    hp: sanitizeClampedFloat(raw['hp'], 0, MAX_SAFE_HP, DEFAULT_HP),
    warmth: sanitizeClampedFloat(raw['warmth'], 0, MAX_WARMTH, MAX_WARMTH),
    upgrades,
    unlockedTechIds,
    hqLevel: sanitizeClampedInt(raw['hqLevel'], 1, 6, 1) as EraLevel,
    hqPaid: sanitizePartialItemRecord(raw['hqPaid']),
    ...(eraBossRetreatedEra ? { eraBossRetreatedEra } : {}),
    clearedObstacleIds,
    ...(unlockedSectorIds.length > 0 ? { unlockedSectorIds } : {}),
    ...(Object.keys(sectorPaid).length > 0 ? { sectorPaid } : {}),
    ...(Object.keys(customPlacements).length > 0 ? { customPlacements } : {}),
    ...(primitive ? { primitive } : {}),
    empire,
    dayTime,
    feverMeter: sanitizeClampedFloat(raw['feverMeter'], 0, MAX_FEVER_METER, 0),
    facilities,
    ...(Object.keys(crewAssignments).length > 0 ? { crewAssignments } : {}),
    ...(recruitedCrewCount > 0 ? { recruitedCrewCount } : {}),
    totalCashEarned: sanitizeNonNegInt(raw['totalCashEarned'], 0),
    victoryShown: Boolean(raw['victoryShown']),
    endlessMode: Boolean(raw['endlessMode']),
  };
}

export function migrateV1ToV2(v1: unknown, maxCarryOverride?: number): SaveSchemaV2 {
  const base = createDefaultSaveV2();
  if (!isRecord(v1)) return base;

  const upgrades: Record<UpgradeKey, number> = { ...base.upgrades };
  if (isRecord(v1['upgrades'])) {
    for (const key of VALID_UPGRADE_KEYS) {
      upgrades[key] = sanitizeClampedInt(v1['upgrades'][key], 0, MAX_UPGRADE_LEVEL, 0);
    }
  }

  const derivedMaxCarry = BASE_V1_MAX_CARRY + upgrades.carry * CARRY_PER_UPGRADE;
  const maxCarry =
    maxCarryOverride !== undefined && Number.isFinite(maxCarryOverride)
      ? Math.max(0, Math.min(MAX_SAFE_CARRIED_STACK, Math.floor(maxCarryOverride)))
      : derivedMaxCarry;

  const hasSplitWood =
    (typeof v1['stashWood'] === 'number' && Number.isFinite(v1['stashWood'])) ||
    (typeof v1['carriedWood'] === 'number' && Number.isFinite(v1['carriedWood']));
  const stashWood = hasSplitWood
    ? sanitizeNonNegInt(v1['stashWood'], 0)
    : sanitizeNonNegInt(v1['wood'], 0);
  const carriedWood = hasSplitWood ? sanitizeNonNegInt(v1['carriedWood'], 0) : 0;

  const stackCount = Math.min(carriedWood, maxCarry);
  const overflowWood = carriedWood - stackCount;
  const carriedStack: CarryItemId[] = Array.from({ length: stackCount }, () => 'wood');

  const facilities: Record<string, SavedFacilityState> = {};
  if (isRecord(v1['facilities'])) {
    for (const [facilityId, rawFacility] of Object.entries(v1['facilities'])) {
      if (!FACILITY_ID_SET.has(facilityId) || !isRecord(rawFacility)) continue;
      facilities[facilityId] = {
        built: Boolean(rawFacility['built']),
        paid: {
          wood: sanitizeNonNegInt(rawFacility['paidWood'], 0),
          cash: sanitizeNonNegInt(rawFacility['paidCash'], 0),
        },
        pendingCash: sanitizeNonNegFloat(rawFacility['pendingCash'], 0),
        pendingWood: sanitizeNonNegFloat(rawFacility['pendingWood'], 0),
      };
    }
  }

  return {
    ...base,
    inventory: {
      wood: stashWood + overflowWood,
      stone: 0,
      meat: 0,
      fur: 0,
      scrap: 0,
      ice: 0,
      cash: sanitizeNonNegInt(v1['cash'], 0),
    },
    carriedStack,
    upgrades,
    hqLevel: sanitizeClampedInt(v1['hqLevel'], 1, 6, 1) as EraLevel,
    hqPaid: {
      wood: sanitizeNonNegInt(v1['hqPaidWood'], 0),
      cash: sanitizeNonNegInt(v1['hqPaidCash'], 0),
    },
    facilities,
    totalCashEarned: sanitizeNonNegInt(v1['totalCashEarned'], 0),
    victoryShown: Boolean(v1['victoryShown']),
    endlessMode: Boolean(v1['endlessMode']),
  };
}

function parseJsonSafely(raw: string | null | undefined): unknown {
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isValidV1Candidate(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && typeof value['hqLevel'] === 'number' && Number.isFinite(value['hqLevel']);
}

export function parseAndMigrateSave(
  rawV2: string | null,
  rawV1?: string | null
): SaveSchemaV2 | null {
  const parsedV2 = parseJsonSafely(rawV2);
  if (isRecord(parsedV2) && parsedV2['schemaVersion'] === 2) {
    return sanitizeSaveV2(parsedV2);
  }

  const parsedV1 = parseJsonSafely(rawV1);
  if (isValidV1Candidate(parsedV1)) {
    return migrateV1ToV2(parsedV1);
  }

  return null;
}

export function loadSaveFromStorage(storage?: StorageLike): SaveSchemaV2 | null {
  const store = storage ?? resolveDefaultStorage();
  if (!store) return null;

  let rawV2: string | null = null;
  let rawV1: string | null = null;
  try {
    rawV2 = store.getItem(SAVE_KEY_V2);
    rawV1 = store.getItem(LEGACY_SAVE_KEY_V1);
  } catch {
    return null;
  }

  const parsedV2 = parseJsonSafely(rawV2);
  if (isRecord(parsedV2) && parsedV2['schemaVersion'] === 2) {
    return sanitizeSaveV2(parsedV2);
  }

  const parsedV1 = parseJsonSafely(rawV1);
  if (isValidV1Candidate(parsedV1)) {
    const migrated = migrateV1ToV2(parsedV1);
    writeSaveToStorage(migrated, store);
    return migrated;
  }

  return null;
}

export function writeSaveToStorage(save: SaveSchemaV2, storage?: StorageLike): boolean {
  const store = storage ?? resolveDefaultStorage();
  if (!store) return false;
  try {
    const clean = sanitizeSaveV2(save);
    store.setItem(SAVE_KEY_V2, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function clearSaveFromStorage(storage?: StorageLike): boolean {
  const store = storage ?? resolveDefaultStorage();
  if (!store) return false;
  try {
    store.removeItem(SAVE_KEY_V2);
    store.removeItem(LEGACY_SAVE_KEY_V1);
    return true;
  } catch {
    return false;
  }
}
