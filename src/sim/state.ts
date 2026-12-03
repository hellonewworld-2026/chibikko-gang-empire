import type { SaveSchemaV2, SavedFacilityState } from '../core/save';
import {
  ALLIES,
  ENEMIES,
  getAllyByFacilityId,
  getBossStageDef,
  type EnemyArchetype,
} from '../data/characters';
import { createEmptyEmpireScores } from '../data/doctrines';
import { getEraBossForEra } from '../data/eraBosses';
import { WORLD_EVENTS } from '../data/events';
import {
  getFacilityEraUpgradeCost,
  getFacilityEvolvedName,
  getFacilityEvolvedShortName,
  getFacilityTierStats,
} from '../data/facilityUpgrades';
import { createEmptyInventory, getItemDef, type ItemCostMap, type ItemId } from '../data/items';
import {
  getStage1FacilityDef,
  getStage1HqDef,
  STAGE_1_SNOWLOT,
} from '../data/stages/stage1_snowlot';
import type { EraLevel, FacilityDef, FacilityId, StageDef } from '../data/stages/types';
import { getTechsByEra } from '../data/techTree';
import { TOOLS, type ToolTier } from '../data/tools';
import {
  getTowerUpgradePlan,
  isTowerFacilityId,
  TOWER_BRANCH_META,
  type TowerBranch,
  type TowerLevel,
} from '../data/towers';
import {
  createDefaultUpgrades,
  getBaseFortressAutoSpeedMult,
  getBaseHarvestPower,
  getBaseHarvestYieldMultiplier,
  getBaseHenchmanSpeed,
  getBaseIncomeMultiplier,
  getBasePlayerAttackDamage,
  getBasePlayerSpeed,
  getSystematicUpgradeTier,
  type UpgradeKey,
  UPGRADE_MAP,
} from '../data/upgrades';
import { createInitialDayNightState } from './dayNight';
import { spawnCelebrationConfetti, spawnFloatingText, spawnParticles } from './effects';
import { computeDoctrineModifiers, resolveDominantPath } from './empire';
import { getFacilityWorldPos } from './facilityPos';
import { createInitialFeverState, getFeverMultipliers } from './fever';
import {
  canPlaceFootprint,
  createInitialGridState,
  getSectorById,
  getSectorPadWorldPos,
  isSectorUnlockable,
  type HeatSource,
  type SectorDef,
  type TileRect,
  TILE_SIZE,
  worldToTile,
} from './grid';
import {
  BONFIRE_HEAT_TILES,
  checkEra2Requirements,
  createInitialPrimitiveState,
  getBonfireHeatIntensity,
  getBonfireUpgradeCost,
  getPopulationCap,
  getRescuedPopulation,
  isSurvivorVisible,
  isWorldPosRevealed,
  type FrozenSurvivorState,
} from './primitive';
import { consumeItem, getTotalItemCount, stashAllCarried } from './stack';
import { getEffectiveMaxHp, getEffectiveWarmRadius } from './survival';
import { computeTechBonuses } from './tech';
import type {
  CrewAssignment,
  FacilityState,
  GameState,
  Henchman,
  ObjectiveHint,
  ObstacleState,
  Raider,
  ResourceNodeState,
  RivalCampState,
  SimCallbacks,
  Snowflake,
} from './types';

function createInitialNodes(stage: StageDef): ResourceNodeState[] {
  return stage.nodes.map((cfg) => {
    const prof = stage.nodeProfiles[cfg.kind];
    return {
      id: cfg.id,
      x: cfg.x,
      y: cfg.y,
      kind: cfg.kind,
      zone: cfg.zone,
      hp: prof.maxHp,
      maxHp: prof.maxHp,
      respawnTimer: 0,
      maxRespawn: prof.respawnSec,
      hitShake: 0,
      requiredTier: prof.requiredTier,
      lockedWarnTimer: 0,
    };
  });
}

function createInitialObstacles(stage: StageDef): ObstacleState[] {
  return stage.obstacles.map((cfg) => {
    const prof = stage.obstacleProfiles[cfg.kind];
    return {
      id: cfg.id,
      kind: cfg.kind,
      x: cfg.x,
      y: cfg.y,
      zone: cfg.zone,
      radius: prof.radius,
      hp: prof.maxHp,
      maxHp: prof.maxHp,
      requiredTier: prof.requiredTier,
      cleared: false,
      hitShake: 0,
      lockedWarnTimer: 0,
    };
  });
}

export function getFacilityMaxHp(def: Readonly<FacilityDef>, eraTier?: EraLevel): number {
  return getFacilityTierStats(def, eraTier ?? def.unlockHqLevel).maxHp;
}

export function getFacilityRepairCost(def: Readonly<FacilityDef>): ItemCostMap {
  const out: ItemCostMap = {};
  for (const [k, req] of Object.entries(def.cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    out[k as ItemId] = Math.max(1, Math.round(req * 0.35));
  }
  return out;
}

function createInitialFacilities(stage: StageDef): Record<FacilityId, FacilityState> {
  const map = {} as Record<FacilityId, FacilityState>;
  for (const def of stage.facilities) {
    const eraTier = def.unlockHqLevel;
    const maxHp = getFacilityMaxHp(def, eraTier);
    map[def.id] = {
      id: def.id,
      built: false,
      eraTier,
      towerBranch: null,
      towerLevel: 1,
      muzzleFlashTimer: 0,
      paid: {},
      hp: maxHp,
      maxHp,
      damaged: false,
      repairPaid: {},
      underAttackTimer: 0,
      buildPopAnim: 0,
      cycleTimer: 0,
      turretCooldown: 0,
      turretAngle: 0,
      cashPileX: def.x + 52,
      cashPileY: def.y + 32,
      pendingCash: 0,
      pendingWood: 0,
      pendingStone: 0,
      pendingMeat: 0,
      pendingFur: 0,
      pendingScrap: 0,
      pendingIce: 0,
      flashTimer: 0,
    };
  }
  return map;
}

function createInitialRivalCamps(stage: StageDef): RivalCampState[] {
  return stage.rivalCamps.map((c) => ({
    id: c.id,
    zone: c.zone,
    x: c.x,
    y: c.y,
    cleared: false,
    respawnTimer: 0,
    spawnedOnce: false,
  }));
}

function createSnowflakes(stage: StageDef): Snowflake[] {
  const list: Snowflake[] = [];
  for (let i = 0; i < 95; i++) {
    list.push({
      x: Math.random() * stage.worldWidth,
      y: Math.random() * stage.worldHeight,
      r: 1.5 + Math.random() * 2.8,
      speedY: 22 + Math.random() * 32,
      driftX: -12 + Math.random() * 24,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

export const CREW_PER_ERA_LIMIT = 4;

const ERA_RECRUIT_NAMES: readonly string[] = [
  'コタロウ', 'サクラ', 'タケシ', 'ユキ', 'レン',
  'アオイ', 'ハルト', 'メイ', 'カイト', 'ヒナ',
  'ソウタ', 'ツバサ', 'リク', 'ミオ', 'ケンジ',
  'ナナ', 'ユウト', 'リン', 'シュン', 'カナ',
  'ダイキ', 'エマ', 'マサト', 'ノア', 'レオ',
];

const ERA_RECRUIT_ALLIES: readonly import('../data/characters').AllyId[] = [
  'ally_pochi',
  'ally_tama',
  'ally_kuro',
  'ally_gori',
];

const ERA_RECRUIT_COLORS: readonly string[] = [
  '#38bdf8',
  '#f59e0b',
  '#f472b6',
  '#22c55e',
  '#a78bfa',
];

export function getMaxCrewForEra(hqLevel: number): number {
  return Math.max(1, Math.min(6, Math.floor(hqLevel))) * CREW_PER_ERA_LIMIT;
}

export interface CrewRoleBonuses {
  readonly harvestSpeedMult: number;
  readonly harvestYieldMult: number;
  readonly attackDamageMult: number;
  readonly maxHpMult: number;
}

export function getCrewRoleBonuses(assignment: Readonly<CrewAssignment>): CrewRoleBonuses {
  if (assignment.kind === 'gather') {
    return {
      harvestSpeedMult: 1.35,
      harvestYieldMult: 1.25,
      attackDamageMult: 1.0,
      maxHpMult: 1.0,
    };
  }
  if (assignment.kind === 'defend') {
    return {
      harvestSpeedMult: 1.0,
      harvestYieldMult: 1.0,
      attackDamageMult: 1.45,
      maxHpMult: 1.35,
    };
  }
  return {
    harvestSpeedMult: 1.0,
    harvestYieldMult: 1.0,
    attackDamageMult: 1.0,
    maxHpMult: 1.0,
  };
}

export function serializeCrewAssignment(a: Readonly<CrewAssignment>): string {
  if (a.kind === 'build_facility') return `build:${a.facilityId}`;
  if (a.kind === 'operate') return `operate:${a.facilityId}`;
  return a.kind;
}

export function parseCrewAssignment(raw: string | undefined): CrewAssignment {
  if (!raw || raw === 'auto' || raw === 'gather') return { kind: 'gather' };
  if (raw === 'guard' || raw === 'defend') return { kind: 'defend' };
  if (raw === 'develop_hq') return { kind: 'develop_hq' };
  if (raw.startsWith('operate:')) {
    const fid = raw.slice('operate:'.length) as FacilityId;
    if (getStage1FacilityDef(fid)) {
      return { kind: 'operate', facilityId: fid };
    }
  }
  if (raw.startsWith('build:')) {
    const fid = raw.slice('build:'.length) as FacilityId;
    if (getStage1FacilityDef(fid)) {
      return { kind: 'build_facility', facilityId: fid };
    }
  }
  return { kind: 'gather' };
}

export function getFacilityOperator(
  state: Readonly<GameState>,
  facilityId: FacilityId
): Henchman | undefined {
  return state.henchmen.find(
    (h) => h.assignment.kind === 'operate' && h.assignment.facilityId === facilityId
  );
}

export function isFacilityOperated(
  state: Readonly<GameState>,
  facilityId: FacilityId
): boolean {
  const fs = state.facilities[facilityId];
  if (!fs?.built || fs.damaged) return false;
  return Boolean(getFacilityOperator(state, facilityId));
}

export function setCrewAssignment(
  state: GameState,
  henchmanId: string,
  assignment: CrewAssignment
): boolean {
  const h = state.henchmen.find((c) => c.id === henchmanId);
  if (!h) return false;

  if (assignment.kind === 'operate') {
    const fs = state.facilities[assignment.facilityId];
    if (!fs?.built) return false;
    // Limit 1 dedicated operator per facility: cleanly release any previous operator
    for (const other of state.henchmen) {
      if (
        other.id !== h.id &&
        other.assignment.kind === 'operate' &&
        other.assignment.facilityId === assignment.facilityId
      ) {
        other.assignment = { kind: 'gather' };
        other.state = 'idle';
      }
    }
  }

  h.assignment = assignment;
  h.targetNodeId = null;
  h.state = 'idle';

  const nextMaxHp = getEffectiveMaxHp(state);
  if (nextMaxHp > state.player.maxHp) {
    state.player.hp += nextMaxHp - state.player.maxHp;
  }
  state.player.maxHp = nextMaxHp;
  state.player.hp = Math.min(nextMaxHp, Math.max(1, state.player.hp));
  return true;
}

export interface FacilityEraUpgradeCheck {
  readonly ok: boolean;
  readonly currentTier: EraLevel;
  readonly nextTier: EraLevel | null;
  readonly cost: ItemCostMap;
  readonly lockedByEra: boolean;
  readonly reason?: string;
}

export function canUpgradeFacilityEra(
  state: Readonly<GameState>,
  facilityId: FacilityId
): FacilityEraUpgradeCheck {
  const def = getStage1FacilityDef(facilityId);
  const fs = state.facilities[facilityId];
  if (!def || !fs || !fs.built) {
    return {
      ok: false,
      currentTier: def?.unlockHqLevel ?? 1,
      nextTier: null,
      cost: {},
      lockedByEra: false,
      reason: '未建築',
    };
  }
  const currentTier = Math.max(def.unlockHqLevel, fs.eraTier) as EraLevel;
  if (currentTier >= 6) {
    return {
      ok: false,
      currentTier,
      nextTier: null,
      cost: {},
      lockedByEra: false,
      reason: 'MAX (Era 6)',
    };
  }
  const nextTier = (currentTier + 1) as EraLevel;
  const cost = getFacilityEraUpgradeCost(def, nextTier);
  if (fs.damaged) {
    return {
      ok: false,
      currentTier,
      nextTier,
      cost,
      lockedByEra: false,
      reason: '破損中（先に修復）',
    };
  }
  if (nextTier > state.hqLevel) {
    return {
      ok: false,
      currentTier,
      nextTier,
      cost,
      lockedByEra: true,
      reason: `HQ Era ${nextTier} 到達で解禁`,
    };
  }
  for (const [k, req] of Object.entries(cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    const itemId = k as ItemId;
    const have = getTotalItemCount(state.inventory, state.player.carriedStack, itemId);
    if (have < req) {
      return {
        ok: false,
        currentTier,
        nextTier,
        cost,
        lockedByEra: false,
        reason: `${getItemDef(itemId).icon}${req} 不足`,
      };
    }
  }
  return { ok: true, currentTier, nextTier, cost, lockedByEra: false };
}

export function upgradeFacilityEra(
  state: GameState,
  facilityId: FacilityId,
  cb?: SimCallbacks
): boolean {
  const check = canUpgradeFacilityEra(state, facilityId);
  if (!check.ok || !check.nextTier) return false;
  const def = getStage1FacilityDef(facilityId);
  const fs = state.facilities[facilityId];
  if (!def || !fs) return false;

  for (const [k, req] of Object.entries(check.cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    consumeItem(state.player.carriedStack, state.inventory, k as ItemId, req);
  }

  const prevMaxHp = fs.maxHp;
  fs.eraTier = check.nextTier;
  const newMaxHp = getFacilityMaxHp(def, fs.eraTier);
  fs.maxHp = newMaxHp;
  fs.hp = Math.min(newMaxHp, fs.hp + Math.max(0, newMaxHp - prevMaxHp));
  fs.buildPopAnim = 1;
  state.groundCacheDirty = true;

  const pos = getFacilityWorldPos(state, def);
  const evolvedName = getFacilityEvolvedShortName(def, fs.eraTier);
  cb?.onSfx?.('rankUp');
  state.screenShake = Math.max(state.screenShake, 5);
  spawnCelebrationConfetti(state, pos.x, pos.y - 16, 26);
  spawnFloatingText(
    state,
    pos.x,
    pos.y - 54,
    `⬆️ ★Era ${fs.eraTier} ${evolvedName} に進化！`,
    '#fde047',
    1.22
  );
  cb?.onSave?.(state);
  return true;
}

export interface TowerBranchUpgradeCheck {
  readonly ok: boolean;
  readonly reason?: string;
  readonly cost: ItemCostMap;
  readonly targetLevel: TowerLevel;
  readonly actionType: 'select' | 'upgrade' | 'switch' | 'maxed';
}

export function canUpgradeTowerBranch(
  state: Readonly<GameState>,
  facilityId: FacilityId,
  targetBranch: TowerBranch
): TowerBranchUpgradeCheck {
  const def = getStage1FacilityDef(facilityId);
  const fs = state.facilities[facilityId];
  if (!def || !fs || !fs.built || fs.damaged || !isTowerFacilityId(facilityId)) {
    return { ok: false, reason: '強化対象外', cost: {}, targetLevel: 1, actionType: 'maxed' };
  }
  const plan = getTowerUpgradePlan(def, targetBranch, fs.towerBranch, fs.towerLevel, state.hqLevel);
  if (!plan) {
    return {
      ok: false,
      reason: 'MAX達成',
      cost: {},
      targetLevel: fs.towerLevel,
      actionType: 'maxed',
    };
  }
  for (const [k, req] of Object.entries(plan.cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    const itemId = k as ItemId;
    const have = getTotalItemCount(state.inventory, state.player.carriedStack, itemId);
    if (have < req) {
      return {
        ok: false,
        reason: `${getItemDef(itemId).icon}${req} 不足`,
        cost: plan.cost,
        targetLevel: plan.targetLevel,
        actionType: plan.actionType,
      };
    }
  }
  return {
    ok: true,
    cost: plan.cost,
    targetLevel: plan.targetLevel,
    actionType: plan.actionType,
  };
}

export function upgradeTowerBranch(
  state: GameState,
  facilityId: FacilityId,
  targetBranch: TowerBranch,
  cb?: SimCallbacks
): boolean {
  const check = canUpgradeTowerBranch(state, facilityId, targetBranch);
  if (!check.ok || check.actionType === 'maxed') return false;
  const def = getStage1FacilityDef(facilityId);
  const fs = state.facilities[facilityId];
  if (!def || !fs) return false;

  for (const [k, req] of Object.entries(check.cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    consumeItem(state.player.carriedStack, state.inventory, k as ItemId, req);
  }

  fs.towerBranch = targetBranch;
  fs.towerLevel = check.targetLevel;
  fs.buildPopAnim = 1;
  fs.flashTimer = 0.8;

  const pos = getFacilityWorldPos(state, def);
  const meta = TOWER_BRANCH_META[targetBranch];
  cb?.onSfx?.('upgrade');
  spawnParticles(state, pos.x, pos.y - 18, meta.color, 10, 'star', 110);
  spawnFloatingText(
    state,
    pos.x,
    pos.y - 54,
    `${meta.icon} ${meta.nameJa} Lv.${fs.towerLevel}！`,
    meta.color,
    1.18
  );
  cb?.onSave?.(state);
  return true;
}

export function getOccupiedRectsExcluding(
  state: Readonly<GameState>,
  excludeFacilityId: FacilityId | null
): TileRect[] {
  const { hqTileX, hqTileY } = state.grid.origin;
  const rects: TileRect[] = [
    { tx: hqTileX - 1, ty: hqTileY - 1, w: 3, h: 3 },
  ];
  for (const def of state.stage.facilities) {
    if (def.id === excludeFacilityId || !state.facilities[def.id]?.built) continue;
    const pos = getFacilityWorldPos(state, def);
    rects.push({ tx: pos.tx, ty: pos.ty, w: pos.tileW, h: pos.tileH });
  }
  return rects;
}

export function relocateFacility(
  state: GameState,
  facilityId: FacilityId,
  targetTx: number,
  targetTy: number,
  cb?: SimCallbacks
): { ok: boolean; reason?: string } {
  if (!state.grid.freePlacementUnlocked) {
    return { ok: false, reason: '3区画開拓後に自由配置が解放されます' };
  }
  const def = getStage1FacilityDef(facilityId);
  const fs = state.facilities[facilityId];
  if (!def || !fs || !fs.built) {
    return { ok: false, reason: '建築済み施設のみ配置換えできます' };
  }

  const w = def.tileW ?? 2;
  const h = def.tileH ?? 2;
  const footprint: TileRect = { tx: targetTx, ty: targetTy, w, h };
  const occupied = getOccupiedRectsExcluding(state, facilityId);
  const check = canPlaceFootprint(state.grid, footprint, occupied);
  if (!check.ok) {
    return { ok: false, reason: check.message ?? 'その場所には配置できません' };
  }

  const origin = state.grid.origin;
  state.grid.customPlacements[facilityId] = {
    facilityId,
    tx: targetTx,
    ty: targetTy,
    dtx: targetTx - origin.hqTileX,
    dty: targetTy - origin.hqTileY,
    w,
    h,
  };

  const newPos = getFacilityWorldPos(state, def);
  fs.cashPileX = newPos.x + 52;
  fs.cashPileY = newPos.y + 32;
  fs.buildPopAnim = 1;

  for (const crew of state.henchmen) {
    if (
      crew.id === facilityId ||
      (crew.assignment.kind === 'operate' && crew.assignment.facilityId === facilityId)
    ) {
      crew.homeX = newPos.padX;
      crew.homeY = newPos.padY;
    }
  }

  state.groundCacheDirty = true;
  state.relocatingFacilityId = null;
  cb?.onSfx?.('buildComplete');
  spawnCelebrationConfetti(state, newPos.x, newPos.y - 14, 18);
  const evolvedName = getFacilityEvolvedShortName(def, fs.eraTier);
  spawnFloatingText(state, newPos.x, newPos.y - 52, `📦 ${evolvedName} を配置換え！`, '#fde047', 1.15);
  cb?.onSave?.(state);
  return { ok: true };
}

export function computeCrewRecruitCost(era: EraLevel, recruitedCrewCount: number): ItemCostMap {
  const idx = Math.max(0, recruitedCrewCount);
  if (era === 1) {
    return { wood: 35 + idx * 15, meat: 12 + idx * 6 };
  }
  if (era === 2) {
    return { wood: 90 + idx * 25, cash: 260 + idx * 120 };
  }
  if (era === 3) {
    return { wood: 180 + idx * 30, scrap: 35 + idx * 10, cash: 900 + idx * 280 };
  }
  if (era === 4) {
    return { scrap: 90 + idx * 18, cash: 3200 + idx * 650 };
  }
  if (era === 5) {
    return { scrap: 180 + idx * 24, ice: 65 + idx * 14, cash: 11000 + idx * 1800 };
  }
  return { scrap: 320 + idx * 30, ice: 160 + idx * 20, cash: 28000 + idx * 3500 };
}

export function getCrewRecruitCost(state: Readonly<GameState>): ItemCostMap {
  return computeCrewRecruitCost(state.hqLevel, state.recruitedCrewCount);
}

export function canRecruitCrew(state: Readonly<GameState>): {
  ok: boolean;
  reason?: string;
  cost: ItemCostMap;
  current: number;
  cap: number;
} {
  const cap = getMaxCrewForEra(state.hqLevel);
  const current = state.henchmen.length;
  const cost = getCrewRecruitCost(state);
  if (state.hqLevel === 1) {
    return {
      ok: false,
      reason: 'Era 1（原始）の仲間は雪原の氷から最大4人まで救出できます',
      cost,
      current,
      cap,
    };
  }
  if (current >= cap) {
    return {
      ok: false,
      reason: `Era ${state.hqLevel} の部下上限（${cap}人）に到達！次の時代で+4人解放`,
      cost,
      current,
      cap,
    };
  }
  for (const [k, req] of Object.entries(cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    const have = getTotalItemCount(state.inventory, state.player.carriedStack, k as ItemId);
    if (have < req) {
      return { ok: false, reason: '資材不足', cost, current, cap };
    }
  }
  return { ok: true, cost, current, cap };
}

export function spawnRecruitedCrewWorker(
  state: GameState,
  recruitIndex: number,
  ignoreCap = false
): Henchman | null {
  const id = `recruit_${recruitIndex}`;
  if (state.henchmen.some((h) => h.id === id)) return null;
  if (!ignoreCap && state.henchmen.length >= getMaxCrewForEra(state.hqLevel)) return null;
  const tech = computeTechBonuses(state.unlockedTechIds);
  const allyId = ERA_RECRUIT_ALLIES[recruitIndex % ERA_RECRUIT_ALLIES.length];
  const allyDef = ALLIES[allyId];
  const name = ERA_RECRUIT_NAMES[recruitIndex % ERA_RECRUIT_NAMES.length];
  const capColor = ERA_RECRUIT_COLORS[recruitIndex % ERA_RECRUIT_COLORS.length];
  const angle = (recruitIndex * 1.15) % (Math.PI * 2);
  const spawnX = state.stage.hqX + Math.cos(angle) * 90;
  const spawnY = state.stage.hqY + Math.sin(angle) * 75;
  const h: Henchman = {
    id,
    allyId,
    name,
    role: 'hauler',
    assignment: { kind: 'gather' },
    x: spawnX,
    y: spawnY,
    homeX: state.stage.hqX,
    homeY: state.stage.hqY + 64,
    vx: 0,
    vy: 0,
    facing: 1,
    facingVisual: 1,
    moveAngle: Math.PI / 2,
    walkPhase: Math.random() * 6,
    swingAnim: 0,
    capColor,
    carriedStack: [],
    maxCarry: (allyDef?.baseCarry ?? 6) + tech.crewCarryBonus,
    actionCooldown: 0,
    state: 'idle',
    targetNodeId: null,
    targetRaiderId: null,
  };
  state.henchmen.push(h);
  return h;
}

export function recruitCrewMember(state: GameState): Henchman | null {
  const check = canRecruitCrew(state);
  if (!check.ok) return null;
  for (const [k, req] of Object.entries(check.cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    consumeItem(state.player.carriedStack, state.inventory, k as ItemId, req);
  }
  const idx = state.recruitedCrewCount;
  const spawned = spawnRecruitedCrewWorker(state, idx);
  if (spawned) {
    state.recruitedCrewCount += 1;
  }
  return spawned;
}

export function spawnRescuedSurvivorWorker(
  state: GameState,
  surv: FrozenSurvivorState,
  ignoreCap = false
): void {
  const workerId = `rescued_${surv.id}`;
  if (state.henchmen.some((h) => h.id === workerId)) return;
  if (!ignoreCap && state.henchmen.length >= getMaxCrewForEra(state.hqLevel)) return;
  const tech = computeTechBonuses(state.unlockedTechIds);
  const allyDef = ALLIES[surv.allyId];
  state.henchmen.push({
    id: workerId,
    allyId: surv.allyId,
    name: surv.name,
    role: 'hauler',
    assignment: { kind: 'gather' },
    x: surv.x,
    y: surv.y,
    homeX: state.stage.hqX,
    homeY: state.stage.hqY + 64,
    vx: 0,
    vy: 0,
    facing: 1,
    facingVisual: 1,
    moveAngle: Math.PI / 2,
    walkPhase: Math.random() * 6,
    swingAnim: 0,
    capColor: surv.capColor,
    carriedStack: [],
    maxCarry: (allyDef?.baseCarry ?? 5) + tech.crewCarryBonus,
    actionCooldown: 0,
    state: 'idle',
    targetNodeId: null,
    targetRaiderId: null,
  });
}

export function spawnHenchmanForFacility(
  state: GameState,
  facilityId: FacilityId,
  ignoreCap = false
): void {
  const def = getStage1FacilityDef(facilityId);
  if (!def || (def.kind !== 'henchman' && def.kind !== 'bodyguard')) return;
  if (state.henchmen.some((h) => h.id === facilityId)) return;
  if (!ignoreCap && state.henchmen.length >= getMaxCrewForEra(state.hqLevel)) return;

  const allyDef = (def.allyId ? ALLIES[def.allyId] : undefined) ?? getAllyByFacilityId(facilityId);
  const role = def.kind === 'bodyguard' ? 'bodyguard' : 'hauler';
  const tech = computeTechBonuses(state.unlockedTechIds);
  const pos = getFacilityWorldPos(state, def);

  const h: Henchman = {
    id: facilityId,
    allyId: allyDef?.id ?? 'ally_pochi',
    name: allyDef?.name ?? def.npcName ?? '子分',
    role,
    assignment: role === 'bodyguard' ? { kind: 'defend' } : { kind: 'gather' },
    x: pos.padX,
    y: pos.padY,
    homeX: pos.padX,
    homeY: pos.padY,
    vx: 0,
    vy: 0,
    facing: 1,
    facingVisual: 1,
    moveAngle: Math.PI / 2,
    walkPhase: Math.random() * 6,
    swingAnim: 0,
    capColor: allyDef?.capColor ?? def.npcCapColor ?? '#2563eb',
    carriedStack: [],
    maxCarry: (allyDef?.baseCarry ?? 6) + tech.crewCarryBonus,
    actionCooldown: 0,
    state: 'idle',
    targetNodeId: null,
    targetRaiderId: null,
  };
  state.henchmen.push(h);
}

export { getFacilityEvolvedName, getFacilityEvolvedShortName };

export function createRaiderEntity(
  state: GameState,
  archetype: EnemyArchetype,
  x: number,
  y: number,
  campId: string | null,
  waveScale = 1
): Raider {
  const def = ENEMIES[archetype];
  const hp = Math.round(def.baseHp * waveScale);
  const initFacing = x < state.stage.hqX ? 1 : -1;
  return {
    id: state.nextEntityId++,
    archetype,
    campId,
    homeX: x,
    homeY: y,
    x,
    y,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    attackDamage: Math.round(def.baseAttack * Math.min(1.8, waveScale)),
    attackRange: def.attackRange,
    attackInterval: def.attackCooldown,
    speed: def.speed,
    facing: initFacing,
    facingVisual: initFacing,
    moveAngle: Math.PI / 2,
    walkPhase: Math.random() * 6,
    hitFlash: 0,
    knockbackX: 0,
    knockbackY: 0,
    attackCooldown: 0.4,
    stolenCash: 0,
    targetFacilityId: null,
    fleeing: false,
    hatColor: def.hatColor,
    isBoss: def.isMiniBoss,
    slowTimer: 0,
    slowRatio: 0,
    abilityCooldown: 0,
    telegraphTimer: 0,
    telegraphMax: 0,
    telegraphX: 0,
    telegraphY: 0,
    telegraphRadius: 0,
  };
}

export function spawnEnemiesForCamp(state: GameState, campState: RivalCampState): void {
  const campDef = state.stage.rivalCamps.find((c) => c.id === campState.id);
  if (!campDef) return;
  let idx = 0;
  for (const group of campDef.enemies) {
    for (let i = 0; i < group.count; i++) {
      const angle = (idx / Math.max(1, campDef.enemies.length * 2)) * Math.PI * 2 + 0.5;
      const dist = 36 + (idx % 3) * 18;
      const rx = campDef.x + Math.cos(angle) * dist;
      const ry = campDef.y + Math.sin(angle) * dist;
      state.raiders.push(createRaiderEntity(state, group.archetype, rx, ry, campDef.id, 1));
      idx += 1;
    }
  }
  campState.spawnedOnce = true;
  campState.cleared = false;
  campState.respawnTimer = 0;
}

export function createInitialState(stage: StageDef = STAGE_1_SNOWLOT): GameState {
  const boss1 = getBossStageDef(1);
  const grid = createInitialGridState(stage.worldWidth, stage.worldHeight, stage.hqX, stage.hqY);
  const state: GameState = {
    stage,
    grid,
    primitive: createInitialPrimitiveState(grid.origin),
    resourceGuideItemId: null,
    time: 0,
    inventory: createEmptyInventory(),
    totalCashEarned: 0,
    hqLevel: 1,
    hqPaid: {},
    hqPopAnim: 0,
    victoryShown: false,
    endlessMode: false,

    player: {
      x: stage.playerSpawnX,
      y: stage.playerSpawnY,
      vx: 0,
      vy: 0,
      facing: 1,
      facingVisual: 1,
      moveAngle: Math.PI / 2,
      walkPhase: 0,
      swingAnim: 0,
      harvestCooldown: 0,
      attackCooldown: 0,
      payCooldown: 0,
      carriedStack: [],
      hp: boss1.baseMaxHp,
      maxHp: boss1.baseMaxHp,
      warmth: 100,
      coldFactor: 0,
      hitFlash: 0,
      faintRecoverTimer: 0,
      stackSwayX: 0,
      stackSwayY: 0,
      lockedNoticeCooldown: 0,
      stepDustTimer: 0,
    },
    upgrades: createDefaultUpgrades(),
    unlockedTechIds: [],
    empire: {
      scores: createEmptyEmpireScores(),
      chosenPerks: [],
      dominantPath: null,
      pendingDoctrineTier: null,
    },
    fever: createInitialFeverState(0),
    dayNight: createInitialDayNightState(25),
    eraBoss: {
      phase: 'idle',
      era: 1,
      bossId: null,
      warningTimer: 0,
      approachAngle: 0.45,
      bossEntityId: null,
      maxHp: 0,
      hp: 0,
    },
    worldEvent: {
      activeId: null,
      timer: 0,
      maxDuration: 0,
      cooldown: 95,
      caravanX: stage.hqX - 96,
      caravanY: stage.hqY + 118,
      caravanClaimed: false,
      prodBoostTimer: 0,
      prodBoostMult: 1,
    },
    relocatingFacilityId: null,

    facilities: createInitialFacilities(stage),
    nodes: createInitialNodes(stage),
    obstacles: createInitialObstacles(stage),
    rivalCamps: createInitialRivalCamps(stage),
    pickups: [],
    flyingItems: [],
    particles: [],
    floatingTexts: [],
    projectiles: [],
    customers: [],
    henchmen: [],
    raiders: [],
    wildlife: [],
    snowflakes: createSnowflakes(stage),

    raidTimer: 66,
    raidWave: 0,
    raidBannerTimer: 0,
    raidApproachAngle: 0.45,
    frostWarnCooldown: 0,
    wildlifeSpawnTimer: 1.8,
    resourceSpeedMult: 1.0,
    remoteStreamTimer: 8.0,
    droneCooldown: 0,
    recruitedCrewCount: 0,
    blizzardTimer: 65,
    blizzardActiveTimer: 0,
    goldenCrateTimer: stage.goldenBonus.firstSpawnSec,
    screenShake: 0,
    payComboPitch: 0,
    payComboDecay: 0,
    groundCacheDirty: true,

    camX: stage.hqX,
    camY: stage.hqY + 40,
    camZoom: 1,
    nextEntityId: 1,
  };

  for (const camp of state.rivalCamps) {
    spawnEnemiesForCamp(state, camp);
  }
  return state;
}

export function hydrateStateFromSave(
  save: SaveSchemaV2,
  stage: StageDef = STAGE_1_SNOWLOT
): GameState {
  const state = createInitialState(stage);
  state.inventory = { ...save.inventory };
  // Fold any legacy backpack items into unified unlimited inventory (zero resource loss, zero double-counting)
  if (Array.isArray(save.carriedStack) && save.carriedStack.length > 0) {
    stashAllCarried([...save.carriedStack], state.inventory);
  }
  state.player.carriedStack = [];
  state.upgrades = { ...save.upgrades };
  state.unlockedTechIds = [...save.unlockedTechIds];
  state.hqLevel = save.hqLevel;
  state.hqPaid = { ...save.hqPaid };
  state.totalCashEarned = save.totalCashEarned;
  state.victoryShown = save.victoryShown;
  state.endlessMode = save.endlessMode;

  state.empire.scores = { ...save.empire.scores };
  state.empire.chosenPerks = save.empire.chosenPerks.map((p) => ({ ...p }));
  state.empire.dominantPath = save.empire.dominantPath ?? resolveDominantPath(state.empire.scores);

  // Restore any unchosen doctrine tier if player saved before picking
  const requiredTiers: Array<1 | 2 | 3> = [];
  if (state.hqLevel >= 2) requiredTiers.push(1);
  if (state.hqLevel >= 4) requiredTiers.push(2);
  if (state.hqLevel >= 6) requiredTiers.push(3);
  for (const t of requiredTiers) {
    if (!state.empire.chosenPerks.some((p) => p.tier === t)) {
      state.empire.pendingDoctrineTier = t;
      break;
    }
  }

  state.dayNight = createInitialDayNightState(save.dayTime);
  state.fever = createInitialFeverState(save.feverMeter);

  const clearedSet = new Set(save.clearedObstacleIds);
  for (const obs of state.obstacles) {
    if (clearedSet.has(obs.id)) {
      obs.cleared = true;
      obs.hp = 0;
    }
  }

  if (Array.isArray(save.unlockedSectorIds)) {
    const validIds = new Set(state.grid.sectors.map((s) => s.id));
    state.grid.unlockedSectorIds = save.unlockedSectorIds.filter((id) => validIds.has(id));
    state.grid.freePlacementUnlocked = state.grid.unlockedSectorIds.length >= 3;
  }
  if (save.sectorPaid) {
    for (const [secId, paid] of Object.entries(save.sectorPaid)) {
      state.grid.sectorPaid[secId] = { ...paid };
    }
  }
  if (save.customPlacements && state.grid.freePlacementUnlocked) {
    const { hqTileX, hqTileY } = state.grid.origin;
    for (const [fid, cp] of Object.entries(save.customPlacements)) {
      const def = getStage1FacilityDef(fid);
      if (!def) continue;
      state.grid.customPlacements[def.id] = {
        facilityId: def.id,
        tx: hqTileX + cp.dtx,
        ty: hqTileY + cp.dty,
        dtx: cp.dtx,
        dty: cp.dty,
        w: cp.w || def.tileW || 2,
        h: cp.h || def.tileH || 2,
      };
    }
  }
  if (save.eraBossRetreatedEra && save.eraBossRetreatedEra === state.hqLevel) {
    const bDef = getEraBossForEra(state.hqLevel);
    if (bDef) {
      state.eraBoss = {
        phase: 'retreated',
        era: state.hqLevel,
        bossId: bDef.id,
        warningTimer: 0,
        approachAngle: 0.45,
        bossEntityId: null,
        maxHp: bDef.hp,
        hp: bDef.hp,
      };
    }
  }
  if (save.primitive) {
    const sp = save.primitive;
    state.primitive.chapter = sp.chapter;
    state.primitive.tutorialStep = sp.tutorialStep ?? (sp.chapter >= 1 ? 7 : 0);
    state.primitive.bonfireLevel = sp.bonfireLevel;
    state.primitive.bonfireFuel = sp.bonfireFuel;
    state.primitive.bonfirePaid = { ...sp.bonfirePaid };
    state.primitive.openingWoodStoked = sp.openingWoodStoked;
    state.primitive.raidsRepelled = sp.raidsRepelled;
    state.primitive.coldSnapSurvived = sp.coldSnapSurvived;
    state.primitive.chieftainDefeated = sp.chieftainDefeated;
    const rescuedSet = new Set(sp.rescuedSurvivorIds);
    for (const surv of state.primitive.survivors) {
      if (rescuedSet.has(surv.id)) {
        surv.rescued = true;
        surv.thawProgress = 1;
        spawnRescuedSurvivorWorker(state, surv, true);
      }
    }
    // Preserve legacy 5th Era 1 survivor ('surv_5') from pre-4/era saves without deleting crew
    if (rescuedSet.has('surv_5')) {
      spawnRescuedSurvivorWorker(
        state,
        {
          id: 'surv_5',
          name: 'キチ',
          allyId: 'ally_pochi',
          capColor: '#38bdf8',
          x: state.stage.hqX,
          y: state.stage.hqY + 64,
          requiredSectorId: 'sec_r1_n',
          minTutorialStep: 7,
          thawProgress: 1,
          rescued: true,
        },
        true
      );
    }
  }

  for (const def of stage.facilities) {
    const saved = save.facilities[def.id];
    const fs = state.facilities[def.id];
    const pos = getFacilityWorldPos(state, def);
    fs.cashPileX = pos.x + 52;
    fs.cashPileY = pos.y + 32;
    if (!saved) continue;
    fs.built = saved.built;
    fs.eraTier = Math.max(def.unlockHqLevel, Math.min(6, saved.eraTier ?? def.unlockHqLevel)) as EraLevel;
    if (isTowerFacilityId(def.id) && saved.towerBranch) {
      fs.towerBranch = saved.towerBranch;
      fs.towerLevel = saved.towerLevel ?? 1;
    }
    fs.maxHp = getFacilityMaxHp(def, fs.eraTier);
    fs.damaged = Boolean(saved.damaged && saved.built);
    fs.hp = fs.damaged ? 0 : fs.maxHp;
    fs.paid = { ...saved.paid };
    fs.pendingCash = saved.pendingCash;
    fs.pendingWood = saved.pendingWood;
    if (fs.built && (def.kind === 'henchman' || def.kind === 'bodyguard')) {
      spawnHenchmanForFacility(state, def.id, true);
    }
  }

  // Restore recruited Era crew without deleting existing over-cap crew from older saves
  const recruited = Math.max(0, Math.floor(save.recruitedCrewCount ?? 0));
  state.recruitedCrewCount = recruited;
  for (let i = 0; i < recruited; i++) {
    spawnRecruitedCrewWorker(state, i, true);
  }

  // Restore explicit player-assigned crew roles (migrating legacy 'auto'/'guard' cleanly)
  if (save.crewAssignments) {
    for (const h of state.henchmen) {
      const raw = save.crewAssignments[h.id];
      if (raw) {
        const parsed = parseCrewAssignment(raw);
        if (parsed.kind === 'operate' && !state.facilities[parsed.facilityId]?.built) {
          h.assignment = { kind: 'gather' };
        } else {
          h.assignment = parsed;
        }
      }
    }
  }

  const maxHp = getEffectiveMaxHp(state);
  state.player.maxHp = maxHp;
  state.player.hp = Math.min(maxHp, Math.max(1, save.hp || maxHp));
  state.player.warmth = Math.min(100, Math.max(0, save.warmth));
  state.groundCacheDirty = true;

  return state;
}

export function serializeStateToSave(state: Readonly<GameState>): SaveSchemaV2 {
  const facilities: Record<string, SavedFacilityState> = {};
  for (const def of state.stage.facilities) {
    const fs = state.facilities[def.id];
    facilities[def.id] = {
      built: fs.built,
      ...(fs.eraTier > def.unlockHqLevel ? { eraTier: fs.eraTier } : {}),
      ...(fs.towerBranch ? { towerBranch: fs.towerBranch, towerLevel: fs.towerLevel } : {}),
      ...(fs.damaged && fs.built ? { damaged: true } : {}),
      paid: { ...fs.paid },
      pendingCash: fs.pendingCash,
      pendingWood: fs.pendingWood,
    };
  }

  const sectorPaid: Record<string, Partial<Record<ItemId, number>>> = {};
  for (const [secId, paid] of Object.entries(state.grid.sectorPaid)) {
    if (Object.values(paid).some((v) => typeof v === 'number' && v > 0)) {
      sectorPaid[secId] = { ...paid };
    }
  }

  const customPlacements: Record<string, import('../core/save').SavedCustomPlacement> = {};
  const { hqTileX, hqTileY } = state.grid.origin;
  for (const [fid, cp] of Object.entries(state.grid.customPlacements)) {
    customPlacements[fid] = {
      dtx: typeof cp.dtx === 'number' ? cp.dtx : cp.tx - hqTileX,
      dty: typeof cp.dty === 'number' ? cp.dty : cp.ty - hqTileY,
      w: cp.w,
      h: cp.h,
    };
  }

  const crewAssignments: Record<string, string> = {};
  for (const h of state.henchmen) {
    const encoded = serializeCrewAssignment(h.assignment);
    if (encoded !== 'gather') {
      crewAssignments[h.id] = encoded;
    }
  }

  const bossPendingRetry =
    state.eraBoss.phase === 'warning' ||
    state.eraBoss.phase === 'active' ||
    state.eraBoss.phase === 'retreated';

  return {
    schemaVersion: 2,
    activeStageId: state.stage.id,
    inventory: { ...state.inventory },
    // Inventory is the sole source of truth; player.carriedStack is purely cosmetic
    carriedStack: [],
    hp: state.player.hp,
    warmth: state.player.warmth,
    upgrades: { ...state.upgrades },
    unlockedTechIds: [...state.unlockedTechIds],
    hqLevel: state.hqLevel,
    hqPaid: { ...state.hqPaid },
    ...(bossPendingRetry && state.eraBoss.era >= 2 ? { eraBossRetreatedEra: state.eraBoss.era } : {}),
    clearedObstacleIds: state.obstacles.filter((o) => o.cleared).map((o) => o.id),
    ...(state.grid.unlockedSectorIds.length > 0
      ? { unlockedSectorIds: [...state.grid.unlockedSectorIds] }
      : {}),
    ...(Object.keys(sectorPaid).length > 0 ? { sectorPaid } : {}),
    ...(Object.keys(customPlacements).length > 0 ? { customPlacements } : {}),
    primitive: {
      chapter: state.primitive.chapter,
      tutorialStep: state.primitive.tutorialStep,
      bonfireLevel: state.primitive.bonfireLevel,
      bonfireFuel: state.primitive.bonfireFuel,
      bonfirePaid: { ...state.primitive.bonfirePaid },
      openingWoodStoked: state.primitive.openingWoodStoked,
      raidsRepelled: state.primitive.raidsRepelled,
      coldSnapSurvived: state.primitive.coldSnapSurvived,
      chieftainDefeated: state.primitive.chieftainDefeated,
      rescuedSurvivorIds: state.primitive.survivors.filter((s) => s.rescued).map((s) => s.id),
    },
    empire: {
      scores: { ...state.empire.scores },
      chosenPerks: state.empire.chosenPerks.map((p) => ({ ...p })),
      dominantPath: state.empire.dominantPath,
    },
    dayTime: state.dayNight.timeSec,
    feverMeter: state.fever.gauge,
    facilities,
    ...(Object.keys(crewAssignments).length > 0 ? { crewAssignments } : {}),
    ...(state.recruitedCrewCount > 0 ? { recruitedCrewCount: state.recruitedCrewCount } : {}),
    totalCashEarned: state.totalCashEarned,
    victoryShown: state.victoryShown,
    endlessMode: state.endlessMode,
  };
}

export function getActiveHeatSources(state: Readonly<GameState>): HeatSource[] {
  const eraRadiusTiles = getEffectiveWarmRadius(state) / TILE_SIZE;
  const bonfireTiles =
    state.hqLevel === 1
      ? BONFIRE_HEAT_TILES[state.primitive.bonfireLevel]
      : Math.max(BONFIRE_HEAT_TILES[state.primitive.bonfireLevel], eraRadiusTiles);
  const intensity = state.hqLevel === 1 ? getBonfireHeatIntensity(state.primitive) : 1;

  const sources: HeatSource[] = [
    {
      tx: state.grid.origin.hqTileX,
      ty: state.grid.origin.hqTileY,
      radiusTiles: bonfireTiles,
      intensity,
    },
  ];

  // Built secondary heat sources (e.g. Cooking Hearth, Orbital Beacon) scaled by eraTier & operator
  for (const def of state.stage.facilities) {
    const fs = state.facilities[def.id];
    if (!def.heatRadiusTiles || !fs?.built || fs.damaged) continue;
    const pos = getFacilityWorldPos(state, def);
    const t = worldToTile(state.grid.origin, pos.x, pos.y);
    const stats = getFacilityTierStats(def, fs.eraTier, isFacilityOperated(state, def.id));
    sources.push({
      tx: t.tx,
      ty: t.ty,
      radiusTiles: stats.heatRadiusTiles,
      intensity: Math.max(0.5, intensity),
    });
  }

  return sources;
}

export function getPlayerToolTier(state: Readonly<GameState>): ToolTier {
  return computeTechBonuses(state.unlockedTechIds).toolTier;
}

export function getPlayerMaxCarry(_state: Readonly<GameState>): number {
  return Number.POSITIVE_INFINITY;
}

export function getHarvestYieldMultiplier(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const thawMult = state.worldEvent.activeId === 'thaw_hunt' ? 1.6 : 1.0;
  return (
    getBaseHarvestYieldMultiplier(state.upgrades.carry) *
    tech.harvestYieldMult *
    doc.carryCapacityMult *
    thawMult
  );
}

function getHousingCrewAuraBonus(state: Readonly<GameState>): number {
  let bonus = 0;
  for (const id of ['straw_tent_1', 'straw_tent_2'] as const) {
    const fs = state.facilities[id];
    if (!fs?.built || fs.damaged) continue;
    const def = getStage1FacilityDef(id);
    if (!def) continue;
    bonus += getFacilityTierStats(def, fs.eraTier, isFacilityOperated(state, id)).housingCrewAuraBonus;
  }
  return bonus;
}

function getAllyPostBonuses(state: Readonly<GameState>): { speedBonus: number; combatBonus: number } {
  let speedBonus = 0;
  let combatBonus = 0;
  for (const def of state.stage.facilities) {
    if (def.kind !== 'henchman' && def.kind !== 'bodyguard') continue;
    const fs = state.facilities[def.id];
    if (!fs?.built || fs.damaged) continue;
    const stats = getFacilityTierStats(def, fs.eraTier, isFacilityOperated(state, def.id));
    speedBonus += stats.postAllySpeedBonus;
    combatBonus += stats.postAllyCombatBonus;
  }
  return { speedBonus, combatBonus };
}

export function getAllyCombatMultiplier(state: Readonly<GameState>): number {
  return 1 + getAllyPostBonuses(state).combatBonus;
}

export function getFeverGainMultiplier(state: Readonly<GameState>): number {
  const doc = computeDoctrineModifiers(state.empire);
  let totemBonus = 0;
  const totemFs = state.facilities.ancestral_totem;
  if (totemFs?.built && !totemFs.damaged) {
    const totemDef = getStage1FacilityDef('ancestral_totem');
    if (totemDef) {
      totemBonus = getFacilityTierStats(
        totemDef,
        totemFs.eraTier,
        isFacilityOperated(state, 'ancestral_totem')
      ).totemFeverGainBonus;
    }
  }
  const auroraMult = state.worldEvent.activeId === 'aurora' ? 2.0 : 1.0;
  return doc.feverGainMult * (1 + totemBonus) * auroraMult;
}

export function getFortressAutoSpeedMult(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  let hearthMult = 1.0;
  const hearthFs = state.facilities.cooking_hearth;
  if (hearthFs?.built && !hearthFs.damaged) {
    const hearthDef = getStage1FacilityDef('cooking_hearth');
    const bonus = hearthDef
      ? getFacilityTierStats(hearthDef, hearthFs.eraTier, isFacilityOperated(state, 'cooking_hearth'))
          .hearthAutoSpeedBonus
      : 0.2;
    hearthMult = 1 + bonus;
  }
  const hasOrbital = Boolean(state.facilities.orbital_beacon?.built && !state.facilities.orbital_beacon?.damaged);
  const housingMult = 1 + getHousingCrewAuraBonus(state);
  return (
    getBaseFortressAutoSpeedMult(state.upgrades.carry) *
    tech.autoGeneratorSpeedMult *
    hearthMult *
    housingMult *
    (hasOrbital ? 1.25 : 1.0)
  );
}

export function getPlayerSpeed(state: Readonly<GameState>): number {
  const doc = computeDoctrineModifiers(state.empire);
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const thawSpeedMult = state.worldEvent.activeId === 'thaw_hunt' ? 1.15 : 1.0;
  return (
    getBasePlayerSpeed(state.upgrades.speed) *
    fever.speedMult *
    Math.sqrt(tech.globalAllBonusMult) *
    thawSpeedMult
  );
}

export function getHenchmanSpeed(state: Readonly<GameState>, speedMult = 1): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const housingMult = 1 + getHousingCrewAuraBonus(state);
  const postSpeedMult = 1 + getAllyPostBonuses(state).speedBonus * 0.4;
  return (
    getBaseHenchmanSpeed(state.upgrades.speed) *
    speedMult *
    tech.crewSpeedMult *
    doc.crewSpeedMult *
    housingMult *
    postSpeedMult
  );
}

export function getHarvestPower(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const tool = TOOLS[tech.toolTier];
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  const era6FeverBoost = state.hqLevel >= 6 && fever.active ? 1.25 : 1;
  let workshopMult = 1;
  const wsFs = state.facilities.stone_workshop;
  if (wsFs?.built && !wsFs.damaged) {
    const wsDef = getStage1FacilityDef('stone_workshop');
    if (wsDef) {
      workshopMult =
        1 +
        getFacilityTierStats(wsDef, wsFs.eraTier, isFacilityOperated(state, 'stone_workshop'))
          .workshopHarvestBonus;
    }
  }
  return (
    getBaseHarvestPower(state.upgrades.power) *
    tool.harvestPowerMult *
    tech.harvestSpeedMult *
    doc.harvestSpeedMult *
    doc.toolEfficiencyMult *
    fever.harvestMult *
    era6FeverBoost *
    workshopMult *
    tech.globalAllBonusMult
  );
}

export function getObstacleClearPower(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const tool = TOOLS[tech.toolTier];
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  return (
    getBaseHarvestPower(state.upgrades.power) *
    tool.obstacleClearMult *
    doc.obstacleClearMult *
    doc.toolEfficiencyMult *
    fever.harvestMult *
    tech.globalAllBonusMult
  );
}

export function getPlayerAttackDamage(state: Readonly<GameState>): number {
  const boss = getBossStageDef(state.hqLevel);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const tool = TOOLS[tech.toolTier];
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  const era6FeverBoost = state.hqLevel >= 6 && fever.active ? 1.25 : 1;
  return Math.round(
    (getBasePlayerAttackDamage(state.upgrades.power) + boss.eraAttackBonus + tool.combatDamageBonus) *
      tech.combatDamageMult *
      doc.combatAttackMult *
      fever.combatMult *
      era6FeverBoost *
      tech.globalAllBonusMult
  );
}

export function getIncomeMultiplier(state: Readonly<GameState>): number {
  const vaultFs = state.facilities.gold_vault;
  const neoFs = state.facilities.neo_stock_exchange;
  const hasVault = Boolean(vaultFs?.built && !vaultFs.damaged);
  const hasNeoExchange = Boolean(neoFs?.built && !neoFs.damaged);

  // Additional +4%/tier global income bonus above base unlock tier for Gold Vault & Neo Stock Exchange
  let extraGlobalBonus = 0;
  if (hasVault && vaultFs) {
    const vDef = getStage1FacilityDef('gold_vault');
    if (vDef && vaultFs.eraTier > vDef.unlockHqLevel) {
      extraGlobalBonus += (vaultFs.eraTier - vDef.unlockHqLevel) * 0.04;
    }
  }
  if (hasNeoExchange && neoFs) {
    const nDef = getStage1FacilityDef('neo_stock_exchange');
    if (nDef && neoFs.eraTier > nDef.unlockHqLevel) {
      extraGlobalBonus += (neoFs.eraTier - nDef.unlockHqLevel) * 0.04;
    }
  }

  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  const era6FeverBoost = state.hqLevel >= 6 && fever.active ? 1.25 : 1;
  const auroraMult = state.worldEvent.activeId === 'aurora' ? 2.0 : 1.0;
  const boostMult = state.worldEvent.prodBoostTimer > 0 ? state.worldEvent.prodBoostMult : 1.0;
  return (
    (getBaseIncomeMultiplier(state.upgrades.income, hasVault, hasNeoExchange) + extraGlobalBonus) *
    tech.shopIncomeMult *
    doc.shopIncomeMult *
    fever.incomeMult *
    era6FeverBoost *
    tech.globalAllBonusMult *
    auroraMult *
    boostMult
  );
}

export function getWarmRadius(state: Readonly<GameState>): number {
  return getEffectiveWarmRadius(state);
}

export interface EraRequirementStatus {
  readonly era: EraLevel;
  readonly unlockedSectors: number;
  readonly requiredSectors: number;
  readonly sectorsOk: boolean;
  readonly upgradedFacilities: number;
  readonly requiredUpgradedFacilities: number;
  readonly facilitiesOk: boolean;
  readonly eraTechsUnlocked: number;
  readonly requiredEraTechs: number;
  readonly techsOk: boolean;
  readonly allMet: boolean;
}

export const ERA_PROGRESSION_MILESTONES: Readonly<
  Record<
    2 | 3 | 4 | 5 | 6,
    { readonly sectors: number; readonly upgradedFacilities: number; readonly eraTechs: number }
  >
> = {
  2: { sectors: 13, upgradedFacilities: 3, eraTechs: 1 },
  3: { sectors: 20, upgradedFacilities: 6, eraTechs: 1 },
  4: { sectors: 27, upgradedFacilities: 9, eraTechs: 1 },
  5: { sectors: 33, upgradedFacilities: 12, eraTechs: 1 },
  6: { sectors: 38, upgradedFacilities: 15, eraTechs: 2 },
};

export function getEraRequirements(state: Readonly<GameState>): EraRequirementStatus {
  const era = state.hqLevel;
  if (era === 1) {
    const req1 = checkEra2Requirements(state);
    return {
      era: 1,
      unlockedSectors: req1.sectors,
      requiredSectors: 8,
      sectorsOk: req1.sectorsOk,
      upgradedFacilities: state.stage.facilities.filter((f) => state.facilities[f.id].built).length,
      requiredUpgradedFacilities: 0,
      facilitiesOk: true,
      eraTechsUnlocked: req1.primitiveTechs,
      requiredEraTechs: 4,
      techsOk: req1.techsOk,
      allMet: req1.allMet,
    };
  }

  const gate = ERA_PROGRESSION_MILESTONES[era];
  const unlockedSectors = state.grid.unlockedSectorIds.length;
  const upgradedFacilities = state.stage.facilities.filter((f) => {
    const fs = state.facilities[f.id];
    return fs.built && fs.eraTier >= era;
  }).length;
  const eraTechIds = getTechsByEra(era).map((t) => t.id);
  const eraTechsUnlocked = eraTechIds.filter((id) => state.unlockedTechIds.includes(id)).length;

  const sectorsOk = unlockedSectors >= gate.sectors;
  const facilitiesOk = upgradedFacilities >= gate.upgradedFacilities;
  const techsOk = eraTechsUnlocked >= gate.eraTechs;

  return {
    era,
    unlockedSectors,
    requiredSectors: gate.sectors,
    sectorsOk,
    upgradedFacilities,
    requiredUpgradedFacilities: gate.upgradedFacilities,
    facilitiesOk,
    eraTechsUnlocked,
    requiredEraTechs: gate.eraTechs,
    techsOk,
    allMet: sectorsOk && facilitiesOk && techsOk,
  };
}

export function isHqUpgradeReadyToShow(state: Readonly<GameState>): boolean {
  if (state.eraBoss.phase !== 'idle') {
    return false;
  }
  if (state.hqLevel === 1) {
    return checkEra2Requirements(state).allMet;
  }
  if (state.hqLevel >= state.stage.hqEras.length) {
    const hqDef = getStage1HqDef(state.hqLevel);
    return (
      !state.victoryShown &&
      Object.keys(hqDef.upgradeCost).length > 0 &&
      getEraRequirements(state).allMet
    );
  }
  return getEraRequirements(state).allMet;
}

export function getRemainingCost(
  cost: Readonly<ItemCostMap>,
  paid: Readonly<Partial<Record<ItemId, number>>>
): Partial<Record<ItemId, number>> {
  const rem: Partial<Record<ItemId, number>> = {};
  for (const [k, req] of Object.entries(cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    const itemId = k as ItemId;
    const left = Math.max(0, req - (paid[itemId] ?? 0));
    if (left > 0) rem[itemId] = left;
  }
  return rem;
}

export function isCostSatisfied(
  cost: Readonly<ItemCostMap>,
  paid: Readonly<Partial<Record<ItemId, number>>>
): boolean {
  for (const [k, req] of Object.entries(cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    if ((paid[k as ItemId] ?? 0) < req) return false;
  }
  return true;
}

export function isFacilityUnlockedNow(
  state: Readonly<GameState>,
  def: Readonly<StageDef['facilities'][number]>
): boolean {
  if (def.unlockHqLevel > state.hqLevel) return false;
  if (state.hqLevel === 1) {
    if ((def.minTutorialStep ?? 0) > state.primitive.tutorialStep) return false;
    if ((def.minChapter ?? 0) > state.primitive.chapter) return false;
  }
  return true;
}

export function isSectorVisibleNow(
  state: Readonly<GameState>,
  sector: Readonly<SectorDef>
): boolean {
  if ((sector.minEra ?? 1) > state.hqLevel) return false;
  if (!isSectorUnlockable(state.grid, sector)) return false;
  if (state.hqLevel > 1) return true;
  const step = state.primitive.tutorialStep;
  // Steps 0..3: keep player focused on core 5x5 bonfire, 1st survivor, tent, branch camp
  if (step < 4) return false;
  // Step 4..6: guide specifically to East sector (sec_r1_e) first to discover Stone!
  if (step < 7) return sector.id === 'sec_r1_e';
  return true;
}

export interface BossUpgradeCheck {
  readonly ok: boolean;
  readonly lockedByGate: boolean;
  readonly reason?: string;
  readonly cost: ItemCostMap;
}

export function checkBossUpgradeEligibility(
  state: Readonly<GameState>,
  key: UpgradeKey
): BossUpgradeCheck {
  const def = UPGRADE_MAP[key];
  const lvl = state.upgrades[key];
  if (lvl >= def.maxLevel) {
    return { ok: false, lockedByGate: false, reason: 'MAX達成', cost: {} };
  }
  const tier = getSystematicUpgradeTier(key, lvl);
  if (state.hqLevel < tier.minEra || state.hqLevel < def.minEraOverall) {
    return { ok: false, lockedByGate: true, reason: tier.lockLabel, cost: tier.cost };
  }
  if (tier.minBonfireLevel && state.hqLevel === 1 && state.primitive.bonfireLevel < tier.minBonfireLevel) {
    return { ok: false, lockedByGate: true, reason: tier.lockLabel, cost: tier.cost };
  }
  if (tier.requiredFacility && !state.facilities[tier.requiredFacility]?.built) {
    return { ok: false, lockedByGate: true, reason: tier.lockLabel, cost: tier.cost };
  }
  if (tier.requiredTech && !state.unlockedTechIds.includes(tier.requiredTech)) {
    return { ok: false, lockedByGate: true, reason: tier.lockLabel, cost: tier.cost };
  }
  for (const [k, req] of Object.entries(tier.cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    const itemId = k as ItemId;
    const have = getTotalItemCount(state.inventory, state.player.carriedStack, itemId);
    if (have < req) {
      return { ok: false, lockedByGate: false, reason: `${getItemDef(itemId).icon}${req} 不足`, cost: tier.cost };
    }
  }
  return { ok: true, lockedByGate: false, cost: tier.cost };
}

export function purchaseBossUpgrade(state: GameState, key: UpgradeKey): boolean {
  const check = checkBossUpgradeEligibility(state, key);
  if (!check.ok) return false;
  for (const [k, req] of Object.entries(check.cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    consumeItem(state.player.carriedStack, state.inventory, k as ItemId, req);
  }
  state.upgrades[key] += 1;
  return true;
}

export function findNearestHarvestableNode(
  state: Readonly<GameState>,
  preferredItem?: ItemId
): ResourceNodeState | null {
  const tier = getPlayerToolTier(state);
  let best: ResourceNodeState | null = null;
  let bestDist = Infinity;
  for (const n of state.nodes) {
    if (n.respawnTimer > 0 || n.requiredTier > tier) continue;
    if (!isWorldPosRevealed(state, n.x, n.y)) continue;
    const prof = state.stage.nodeProfiles[n.kind];
    if (preferredItem && preferredItem !== 'cash' && !prof.yields[preferredItem]) continue;
    const d = Math.hypot(n.x - state.player.x, n.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

export function getNextObjective(state: Readonly<GameState>): ObjectiveHint {
  // 0. Player explicitly tapped a resource pill to locate its source
  if (state.resourceGuideItemId && state.resourceGuideItemId !== 'cash') {
    const guidedNode = findNearestHarvestableNode(state, state.resourceGuideItemId);
    const def = getItemDef(state.resourceGuideItemId);
    if (guidedNode) {
      return {
        label: `${def.icon} ${def.name}の場所：${def.sourceHint}`,
        targetX: guidedNode.x,
        targetY: guidedNode.y,
        kind: 'wood',
      };
    }
  }

  // 1. Era Boss climax encounter (active/warning or retreated retry)
  if (state.eraBoss.phase === 'warning' || state.eraBoss.phase === 'active') {
    const bossEntity = state.raiders.find((r) => Boolean(r.eraBossId));
    const dist = 360;
    const tx = bossEntity
      ? bossEntity.x
      : state.stage.hqX + Math.cos(state.eraBoss.approachAngle) * dist;
    const ty = bossEntity
      ? bossEntity.y
      : state.stage.hqY + Math.sin(state.eraBoss.approachAngle) * dist;
    return {
      label:
        state.eraBoss.phase === 'warning'
          ? `🚨 時代ボス接近中！(${Math.ceil(state.eraBoss.warningTimer)}s)`
          : '⚔️ 時代ボスを撃破して新時代へ進め！',
      targetX: tx,
      targetY: ty,
      kind: 'raider',
    };
  }
  if (state.eraBoss.phase === 'retreated') {
    return {
      label: '⚔️ HQパッドに立って時代ボスへ再挑戦しよう！',
      targetX: state.stage.hqPadX,
      targetY: state.stage.hqPadY,
      kind: 'hq',
    };
  }

  // 1b. Active base raid (non-camp raiders)
  const baseRaiders = state.raiders.filter((r) => r.campId === null);
  if (baseRaiders.length > 0) {
    let best = baseRaiders[0];
    let bestD = Infinity;
    for (const r of baseRaiders) {
      const d = Math.hypot(r.x - state.player.x, r.y - state.player.y);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return {
      label: '⚠️ 隣の部族の襲撃を撃退しろ！',
      targetX: best.x,
      targetY: best.y,
      kind: 'raider',
    };
  }

  // 1c. Unclaimed Trading Caravan at HQ Plaza
  if (state.worldEvent.activeId === 'caravan' && !state.worldEvent.caravanClaimed) {
    return {
      label: `${WORLD_EVENTS.caravan.icon} 交易キャラバン到着！近づいて特別報酬を選ぼう`,
      targetX: state.worldEvent.caravanX,
      targetY: state.worldEvent.caravanY,
      kind: 'cash',
    };
  }

  // 2. Era 1 — Strict Guided Step-by-Step Tutorial (Steps 0..6) & Systematic Expansion (Step 7+)
  if (state.hqLevel === 1) {
    const prim = state.primitive;
    const haveWood = getTotalItemCount(state.inventory, state.player.carriedStack, 'wood');
    const haveStone = getTotalItemCount(state.inventory, state.player.carriedStack, 'stone');
    const step = prim.tutorialStep;

    // Emergency: Bonfire almost out!
    if (prim.bonfireFuel < 20 && step >= 1) {
      if (haveWood >= 1) {
        return {
          label: '🔥 焚き火が消えそうだ！中央の焚き火に薪をくべろ！',
          targetX: state.stage.hqX,
          targetY: state.stage.hqY + 46,
          kind: 'hq',
        };
      }
      const branch = findNearestHarvestableNode(state, 'wood');
      if (branch) {
        return {
          label: '🔥 焚き火の薪が足りない！落ち枝を拾え！',
          targetX: branch.x,
          targetY: branch.y,
          kind: 'wood',
        };
      }
    }

    // Step 0: Gather fallen branches & stoke bonfire 3 times
    if (step === 0) {
      if (haveWood >= 1) {
        return {
          label: `① 中央の焚き火に近づいて薪をくべよう (${prim.openingWoodStoked}/3)`,
          targetX: state.stage.hqX,
          targetY: state.stage.hqY + 46,
          kind: 'hq',
        };
      }
      const branch = findNearestHarvestableNode(state, 'wood');
      if (branch) {
        return {
          label: `① 落ち枝に近づいて薪を拾おう (${prim.openingWoodStoked}/3)`,
          targetX: branch.x,
          targetY: branch.y,
          kind: 'wood',
        };
      }
    }

    // Step 1: Rescue 1st lone survivor (Chibita)
    if (step === 1) {
      const surv1 = prim.survivors.find((s) => s.id === 'surv_1' && !s.rescued);
      if (surv1) {
        return {
          label: `② 凍えた仲間「${surv1.name}」に近づいて解凍救出しよう`,
          targetX: surv1.x,
          targetY: surv1.y,
          kind: 'build',
        };
      }
    }

    // Step 2: Build 1st Straw Tent
    if (step === 2) {
      const tent1 = state.stage.facilities.find((f) => f.id === 'straw_tent_1');
      if (tent1 && !state.facilities.straw_tent_1.built) {
        const pos = getFacilityWorldPos(state, tent1);
        const rem = getRemainingCost(tent1.cost, state.facilities.straw_tent_1.paid);
        const needW = rem.wood ?? 0;
        if (haveWood >= needW) {
          return {
            label: `③ わらテント①の枠に立って建てよう！(🪵${needW})`,
            targetX: pos.padX,
            targetY: pos.padY,
            kind: 'build',
          };
        }
        const branch = findNearestHarvestableNode(state, 'wood');
        if (branch) {
          return {
            label: `③ わらテント①用の枝を集めよう (🪵${haveWood}/${needW})`,
            targetX: branch.x,
            targetY: branch.y,
            kind: 'wood',
          };
        }
      }
    }

    // Step 3: Build Branch Camp
    if (step === 3) {
      const camp = state.stage.facilities.find((f) => f.id === 'branch_camp');
      if (camp && !state.facilities.branch_camp.built) {
        const pos = getFacilityWorldPos(state, camp);
        const rem = getRemainingCost(camp.cost, state.facilities.branch_camp.paid);
        const needW = rem.wood ?? 0;
        if (haveWood >= Math.min(needW, 4)) {
          return {
            label: `④ 枝拾い小屋を建てて薪集めを自動化しよう (残り🪵${needW})`,
            targetX: pos.padX,
            targetY: pos.padY,
            kind: 'build',
          };
        }
        const branch = findNearestHarvestableNode(state, 'wood');
        if (branch) {
          return {
            label: `④ 枝拾い小屋用の枝を集めよう (🪵${haveWood}/${needW})`,
            targetX: branch.x,
            targetY: branch.y,
            kind: 'wood',
          };
        }
      }
    }

    // Step 4: Expand East snow sector to discover Stone!
    if (step === 4) {
      const east = getSectorById(state.grid, 'sec_r1_e');
      if (east && !state.grid.unlockedSectorIds.includes('sec_r1_e')) {
        const pad = getSectorPadWorldPos(state.grid, east);
        const paid = state.grid.sectorPaid['sec_r1_e']?.wood ?? 0;
        const needW = Math.max(0, (east.baseCost.wood ?? 10) - paid);
        if (haveWood >= Math.min(needW, 4)) {
          return {
            label: `⑤ 東の雪区画（🔒東の雪原）に立って除雪しよう！(残り🪵${needW})`,
            targetX: pad.x,
            targetY: pad.y,
            kind: 'obstacle',
          };
        }
        const branch = findNearestHarvestableNode(state, 'wood');
        if (branch) {
          return {
            label: `⑤ 東区画の除雪用に枝を集めよう (🪵${haveWood}/${needW})`,
            targetX: branch.x,
            targetY: branch.y,
            kind: 'wood',
          };
        }
      }
    }

    // Step 5: Rescue 2nd survivor if nearby or mine Stone & build Stone Quarry!
    if (step === 5) {
      const quarry = state.stage.facilities.find((f) => f.id === 'stone_quarry');
      if (quarry && !state.facilities.stone_quarry.built) {
        const pos = getFacilityWorldPos(state, quarry);
        const rem = getRemainingCost(quarry.cost, state.facilities.stone_quarry.paid);
        const needS = rem.stone ?? 0;
        const needW = rem.wood ?? 0;
        if ((needS > 0 && haveStone >= Math.min(needS, 3)) || (needW > 0 && haveWood >= Math.min(needW, 5))) {
          return {
            label: `⑥ 石切り場に資材を運んで建てよう！(🪵${needW} 🪨${needS})`,
            targetX: pos.padX,
            targetY: pos.padY,
            kind: 'build',
          };
        }
        if (needS > 0 && haveStone < needS) {
          const rock = findNearestHarvestableNode(state, 'stone');
          if (rock) {
            return {
              label: `⑥ 東の岩場を叩いて石を集めよう (🪨${haveStone}/${needS})`,
              targetX: rock.x,
              targetY: rock.y,
              kind: 'wood',
            };
          }
        }
        const branch = findNearestHarvestableNode(state, 'wood');
        if (branch) {
          return {
            label: `⑥ 石切り場用の枝を集めよう (🪵${haveWood}/${needW})`,
            targetX: branch.x,
            targetY: branch.y,
            kind: 'wood',
          };
        }
      }
    }

    // Step 6: CRYSTAL-CLEAR Bonfire Lv.2 upgrade instruction!
    if (step === 6 && prim.bonfireLevel < 2) {
      const bCost = getBonfireUpgradeCost(1)!;
      const rem = getRemainingCost(bCost, prim.bonfirePaid);
      const needW = rem.wood ?? 0;
      const needS = rem.stone ?? 0;
      if ((needW > 0 && haveWood >= Math.min(needW, 5)) || (needS > 0 && haveStone >= Math.min(needS, 3))) {
        return {
          label: `⑦ 焚き火の下の🔥パッドに立って「焚き火 Lv.2」に強化しよう！(🪵${needW} 🪨${needS})`,
          targetX: state.stage.hqPadX,
          targetY: state.stage.hqPadY,
          kind: 'hq',
        };
      }
      if (needS > 0 && haveStone < needS) {
        const rock = findNearestHarvestableNode(state, 'stone');
        if (rock) {
          return {
            label: `⑦ 焚き火Lv.2用の石を集めよう (🪨${haveStone}/${needS})`,
            targetX: rock.x,
            targetY: rock.y,
            kind: 'wood',
          };
        }
      }
      const branch = findNearestHarvestableNode(state, 'wood');
      if (branch) {
        return {
          label: `⑦ 焚き火Lv.2用の薪を集めよう (🪵${haveWood}/${needW})`,
          targetX: branch.x,
          targetY: branch.y,
          kind: 'wood',
        };
      }
    }

    // Step 7+: Suggest rescuing a visible survivor if housing cap allows!
    const pop = getRescuedPopulation(prim);
    const popCap = getPopulationCap(state);
    if (pop < popCap) {
      const visSurv = prim.survivors.find((s) => isSurvivorVisible(state, s));
      if (visSurv) {
        return {
          label: `🧊 開拓区画の「${visSurv.name}」を解凍して仲間にしよう (👥${pop}/${popCap})`,
          targetX: visSurv.x,
          targetY: visSurv.y,
          kind: 'build',
        };
      }
    }

    // Chapter 1-4: Bonfire upgrade when ready
    const bonfireCost = getBonfireUpgradeCost(prim.bonfireLevel);
    if (step >= 7 && bonfireCost && prim.bonfireLevel < prim.chapter + 2) {
      const rem = getRemainingCost(bonfireCost, prim.bonfirePaid);
      const canContribute = Object.entries(rem).some(([k, need]) => {
        if (typeof need !== 'number' || need <= 0) return false;
        return getTotalItemCount(state.inventory, state.player.carriedStack, k as ItemId) >= Math.min(need, 5);
      });
      if (canContribute) {
        return {
          label: `🔥 焚き火の下パッドで「大焚き火 Lv.${prim.bonfireLevel + 1}」へ強化しよう`,
          targetX: state.stage.hqPadX,
          targetY: state.stage.hqPadY,
          kind: 'hq',
        };
      }
    }

    // Chapter 4: Rival Chieftain check
    if (prim.chapter >= 4 && !prim.chieftainDefeated) {
      const bossCamp = state.rivalCamps.find((c) => c.id === 'camp_z4_north_boss');
      if (bossCamp) {
        return {
          label: '⚔️ 最北端の族長を倒して次の時代を切り開け！',
          targetX: bossCamp.x,
          targetY: bossCamp.y,
          kind: 'raider',
        };
      }
    }
  }

  // 3. Unlocked unbuilt facility that can be contributed to
  const unlockedUnbuilt = state.stage.facilities.filter(
    (f) => isFacilityUnlockedNow(state, f) && !state.facilities[f.id].built
  );

  for (const f of unlockedUnbuilt) {
    const pos = getFacilityWorldPos(state, f);
    const rem = getRemainingCost(f.cost, state.facilities[f.id].paid);
    for (const [k, need] of Object.entries(rem)) {
      if (typeof need !== 'number' || need <= 0) continue;
      const have = getTotalItemCount(state.inventory, state.player.carriedStack, k as ItemId);
      if (have >= Math.min(need, k === 'cash' ? 15 : 3)) {
        return {
          label: `${f.shortName}を建設しよう`,
          targetX: pos.padX,
          targetY: pos.padY,
          kind: 'build',
        };
      }
    }
  }

  // 4. HQ Era Upgrade / Era 6 Crown Monument (when Era milestones are met)
  if (isHqUpgradeReadyToShow(state)) {
    const hqDef = getStage1HqDef(state.hqLevel);
    const rem = getRemainingCost(hqDef.upgradeCost, state.hqPaid);
    const isMonument = state.hqLevel >= state.stage.hqEras.length;
    const nextDef = isMonument ? hqDef : getStage1HqDef((state.hqLevel + 1) as typeof state.hqLevel);
    for (const [k, need] of Object.entries(rem)) {
      if (typeof need !== 'number' || need <= 0) continue;
      const have = getTotalItemCount(state.inventory, state.player.carriedStack, k as ItemId);
      if (have >= Math.min(need, k === 'cash' ? 20 : 5)) {
        return {
          label: isMonument
            ? '👑 ネオ帝国王冠モニュメントを建設して完全制覇！'
            : `👑 時代の夜明け → Era ${nextDef.level} ${nextDef.eraName}`,
          targetX: state.stage.hqPadX,
          targetY: state.stage.hqPadY,
          kind: 'hq',
        };
      }
    }
  }

  // 4b. Era 2..6 Progression Milestones guide (sectors / facility era upgrades / era tech)
  if (state.hqLevel >= 2 && !state.victoryShown) {
    const req = getEraRequirements(state);
    if (!req.sectorsOk) {
      const nextSec = state.grid.sectors.find((s) => isSectorVisibleNow(state, s));
      if (nextSec) {
        const pad = getSectorPadWorldPos(state.grid, nextSec);
        return {
          label: `🗺️ 領土を開拓しよう（${req.unlockedSectors}/${req.requiredSectors}区画）: ${nextSec.name}`,
          targetX: pad.x,
          targetY: pad.y,
          kind: 'obstacle',
        };
      }
    }
    if (!req.facilitiesOk) {
      const upgradable = state.stage.facilities.find((f) => {
        const fs = state.facilities[f.id];
        return fs.built && !fs.damaged && fs.eraTier < state.hqLevel;
      });
      if (upgradable) {
        const pos = getFacilityWorldPos(state, upgradable);
        const curName = getFacilityEvolvedShortName(upgradable, state.facilities[upgradable.id].eraTier);
        return {
          label: `⬆️ 施設をタップしてEra ${state.hqLevel}へ進化（${req.upgradedFacilities}/${req.requiredUpgradedFacilities}）: ${curName}`,
          targetX: pos.x,
          targetY: pos.y,
          kind: 'build',
        };
      }
    }
    if (!req.techsOk) {
      return {
        label: `🔬 Era ${state.hqLevel} の文明技術を研究しよう（${req.eraTechsUnlocked}/${req.requiredEraTechs}）`,
        targetX: state.stage.hqX,
        targetY: state.stage.hqY,
        kind: 'tech',
      };
    }
  }

  // 5. Pending cash pile (Era 2-4; Era 5+ auto-collects 100%)
  const bigCashFacility = state.stage.facilities.find(
    (f) => state.facilities[f.id].built && state.facilities[f.id].pendingCash >= 12
  );
  if (bigCashFacility) {
    const fs = state.facilities[bigCashFacility.id];
    return {
      label: `交易貨を回収しよう (💵+${Math.floor(fs.pendingCash)})`,
      targetX: fs.cashPileX,
      targetY: fs.cashPileY,
      kind: 'cash',
    };
  }

  // 6. Clearable nearby obstacle (snow / rubble / ice wall)
  const tier = getPlayerToolTier(state);
  const clearableObs = state.obstacles.find((o) => !o.cleared && o.requiredTier <= tier);
  if (clearableObs && unlockedUnbuilt.length === 0 && state.hqLevel < 6) {
    const prof = state.stage.obstacleProfiles[clearableObs.kind];
    return {
      label: `${prof.name}を開拓して縄張りを広げよう！`,
      targetX: clearableObs.x,
      targetY: clearableObs.y,
      kind: 'obstacle',
    };
  }

  // 7. Missing resource for next facility or HQ upgrade
  if (unlockedUnbuilt.length > 0) {
    const f = unlockedUnbuilt[0];
    const pos = getFacilityWorldPos(state, f);
    const rem = getRemainingCost(f.cost, state.facilities[f.id].paid);
    const missingEntry = Object.entries(rem).find(([k, need]) => {
      if (typeof need !== 'number' || need <= 0 || k === 'cash') return false;
      return getTotalItemCount(state.inventory, state.player.carriedStack, k as ItemId) < need;
    });
    if (missingEntry) {
      const itemId = missingEntry[0] as ItemId;
      const node = findNearestHarvestableNode(state, itemId);
      if (node) {
        return {
          label: `${f.shortName}用に${getItemDef(itemId).name}を集めよう`,
          targetX: node.x,
          targetY: node.y,
          kind: 'wood',
        };
      }
    }
    return {
      label: `次の目標: ${f.shortName}`,
      targetX: pos.padX,
      targetY: pos.padY,
      kind: 'build',
    };
  }

  if (state.hqLevel < state.stage.hqEras.length) {
    const nextDef = getStage1HqDef((state.hqLevel + 1) as typeof state.hqLevel);
    return {
      label: `次の時代へ → Era ${nextDef.level} ${nextDef.eraName}`,
      targetX: state.stage.hqPadX,
      targetY: state.stage.hqPadY,
      kind: 'hq',
    };
  }

  if (!state.victoryShown) {
    return {
      label: '👑 王冠モニュメントを建設して6時代完全制覇へ！',
      targetX: state.stage.hqPadX,
      targetY: state.stage.hqPadY,
      kind: 'hq',
    };
  }

  return {
    label: '🚀 近未来ネオ・ちびっこ帝国 完成！全路線＆研究を極めよう',
    targetX: state.stage.hqX,
    targetY: state.stage.hqY,
    kind: 'done',
  };
}
