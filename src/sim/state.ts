import type { SaveSchemaV2, SavedFacilityState } from '../core/save';
import {
  ALLIES,
  ENEMIES,
  getAllyByFacilityId,
  getBossStageDef,
  type EnemyArchetype,
} from '../data/characters';
import { createEmptyEmpireScores } from '../data/doctrines';
import { createEmptyInventory, getItemDef, type ItemCostMap, type ItemId } from '../data/items';
import {
  getStage1FacilityDef,
  getStage1HqDef,
  STAGE_1_SNOWLOT,
} from '../data/stages/stage1_snowlot';
import type { FacilityDef, FacilityId, StageDef } from '../data/stages/types';
import { TOOLS, type ToolTier } from '../data/tools';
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
import { computeDoctrineModifiers, resolveDominantPath } from './empire';
import { createInitialFeverState, getFeverMultipliers } from './fever';
import {
  createInitialGridState,
  getSectorById,
  getSectorPadWorldPos,
  isSectorUnlockable,
  type HeatSource,
  type SectorDef,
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
  FacilityState,
  GameState,
  Henchman,
  ObjectiveHint,
  ObstacleState,
  Raider,
  ResourceNodeState,
  RivalCampState,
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

export function getFacilityMaxHp(def: Readonly<FacilityDef>): number {
  const era = Math.max(1, def.unlockHqLevel);
  if (def.kind === 'turret') {
    return 160 + era * 35;
  }
  return 100 + era * 25;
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
    const maxHp = getFacilityMaxHp(def);
    map[def.id] = {
      id: def.id,
      built: false,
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

export const CREW_PER_ERA_LIMIT = 5;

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

export function serializeCrewAssignment(a: Readonly<import('./types').CrewAssignment>): string {
  if (a.kind === 'build_facility') return `build:${a.facilityId}`;
  return a.kind;
}

export function parseCrewAssignment(raw: string | undefined): import('./types').CrewAssignment {
  if (!raw || raw === 'auto') return { kind: 'auto' };
  if (raw === 'guard') return { kind: 'guard' };
  if (raw === 'develop_hq') return { kind: 'develop_hq' };
  if (raw.startsWith('build:')) {
    const fid = raw.slice('build:'.length) as FacilityId;
    if (getStage1FacilityDef(fid)) {
      return { kind: 'build_facility', facilityId: fid };
    }
  }
  return { kind: 'auto' };
}

export function setCrewAssignment(
  state: GameState,
  henchmanId: string,
  assignment: import('./types').CrewAssignment
): boolean {
  const h = state.henchmen.find((c) => c.id === henchmanId);
  if (!h) return false;
  h.assignment = assignment;
  h.targetNodeId = null;
  h.state = 'idle';
  return true;
}

export function getCrewRecruitCost(state: Readonly<GameState>): ItemCostMap {
  const idx = Math.max(0, state.recruitedCrewCount);
  const era = state.hqLevel;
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
      reason: 'Era 1（原始）の仲間は雪原の氷から最大5人まで救出できます',
      cost,
      current,
      cap,
    };
  }
  if (current >= cap) {
    return {
      ok: false,
      reason: `Era ${state.hqLevel} の部下上限（${cap}人）に到達！次の時代で+5人解放`,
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

export function spawnRecruitedCrewWorker(state: GameState, recruitIndex: number): Henchman | null {
  const id = `recruit_${recruitIndex}`;
  if (state.henchmen.some((h) => h.id === id)) return null;
  if (state.henchmen.length >= getMaxCrewForEra(state.hqLevel)) return null;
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
    assignment: { kind: 'auto' },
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

export function spawnRescuedSurvivorWorker(state: GameState, surv: FrozenSurvivorState): void {
  const workerId = `rescued_${surv.id}`;
  if (state.henchmen.some((h) => h.id === workerId)) return;
  if (state.henchmen.length >= getMaxCrewForEra(state.hqLevel)) return;
  const tech = computeTechBonuses(state.unlockedTechIds);
  const allyDef = ALLIES[surv.allyId];
  state.henchmen.push({
    id: workerId,
    allyId: surv.allyId,
    name: surv.name,
    role: 'hauler',
    assignment: { kind: 'auto' },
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

export function spawnHenchmanForFacility(state: GameState, facilityId: FacilityId): void {
  const def = getStage1FacilityDef(facilityId);
  if (!def || (def.kind !== 'henchman' && def.kind !== 'bodyguard')) return;
  if (state.henchmen.some((h) => h.id === facilityId)) return;
  if (state.henchmen.length >= getMaxCrewForEra(state.hqLevel)) return;

  const allyDef = (def.allyId ? ALLIES[def.allyId] : undefined) ?? getAllyByFacilityId(facilityId);
  const role = def.kind === 'bodyguard' ? 'bodyguard' : 'hauler';
  const tech = computeTechBonuses(state.unlockedTechIds);

  const h: Henchman = {
    id: facilityId,
    allyId: allyDef?.id ?? 'ally_pochi',
    name: allyDef?.name ?? def.npcName ?? '子分',
    role,
    assignment: role === 'bodyguard' ? { kind: 'guard' } : { kind: 'auto' },
    x: def.padX,
    y: def.padY,
    homeX: def.padX,
    homeY: def.padY,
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
        spawnRescuedSurvivorWorker(state, surv);
      }
    }
  }

  for (const def of stage.facilities) {
    const saved = save.facilities[def.id];
    if (!saved) continue;
    const fs = state.facilities[def.id];
    fs.built = saved.built;
    fs.damaged = Boolean(saved.damaged && saved.built);
    fs.hp = fs.damaged ? 0 : fs.maxHp;
    fs.paid = { ...saved.paid };
    fs.pendingCash = saved.pendingCash;
    fs.pendingWood = saved.pendingWood;
    if (fs.built && (def.kind === 'henchman' || def.kind === 'bodyguard')) {
      spawnHenchmanForFacility(state, def.id);
    }
  }

  // Restore recruited Era crew (respecting 5-per-Era limit)
  const recruited = Math.max(0, Math.floor(save.recruitedCrewCount ?? 0));
  state.recruitedCrewCount = recruited;
  for (let i = 0; i < recruited; i++) {
    spawnRecruitedCrewWorker(state, i);
  }

  // Restore explicit player-assigned crew roles
  if (save.crewAssignments) {
    for (const h of state.henchmen) {
      const raw = save.crewAssignments[h.id];
      if (raw) {
        h.assignment = parseCrewAssignment(raw);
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

  const crewAssignments: Record<string, string> = {};
  for (const h of state.henchmen) {
    const encoded = serializeCrewAssignment(h.assignment);
    if (encoded !== 'auto') {
      crewAssignments[h.id] = encoded;
    }
  }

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
    clearedObstacleIds: state.obstacles.filter((o) => o.cleared).map((o) => o.id),
    ...(state.grid.unlockedSectorIds.length > 0
      ? { unlockedSectorIds: [...state.grid.unlockedSectorIds] }
      : {}),
    ...(Object.keys(sectorPaid).length > 0 ? { sectorPaid } : {}),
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

  // Built secondary heat sources (e.g. Cooking Hearth, Orbital Beacon)
  for (const def of state.stage.facilities) {
    if (!def.heatRadiusTiles || !state.facilities[def.id]?.built) continue;
    const t = worldToTile(state.grid.origin, def.x, def.y);
    sources.push({
      tx: t.tx,
      ty: t.ty,
      radiusTiles: def.heatRadiusTiles,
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
  return getBaseHarvestYieldMultiplier(state.upgrades.carry) * tech.harvestYieldMult * doc.carryCapacityMult;
}

export function getFortressAutoSpeedMult(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const hasHearth = Boolean(state.facilities.cooking_hearth?.built);
  const hasOrbital = Boolean(state.facilities.orbital_beacon?.built);
  return (
    getBaseFortressAutoSpeedMult(state.upgrades.carry) *
    tech.autoGeneratorSpeedMult *
    (hasHearth ? 1.2 : 1.0) *
    (hasOrbital ? 1.25 : 1.0)
  );
}

export function getPlayerSpeed(state: Readonly<GameState>): number {
  const doc = computeDoctrineModifiers(state.empire);
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  const tech = computeTechBonuses(state.unlockedTechIds);
  return getBasePlayerSpeed(state.upgrades.speed) * fever.speedMult * Math.sqrt(tech.globalAllBonusMult);
}

export function getHenchmanSpeed(state: Readonly<GameState>, speedMult = 1): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  return getBaseHenchmanSpeed(state.upgrades.speed) * speedMult * tech.crewSpeedMult * doc.crewSpeedMult;
}

export function getHarvestPower(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const tool = TOOLS[tech.toolTier];
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  const era6FeverBoost = state.hqLevel >= 6 && fever.active ? 1.25 : 1;
  return (
    getBaseHarvestPower(state.upgrades.power) *
    tool.harvestPowerMult *
    tech.harvestSpeedMult *
    doc.harvestSpeedMult *
    doc.toolEfficiencyMult *
    fever.harvestMult *
    era6FeverBoost *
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
  const hasVault = Boolean(state.facilities.gold_vault?.built);
  const hasNeoExchange = Boolean(state.facilities.neo_stock_exchange?.built);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const fever = getFeverMultipliers(state.fever, doc.bossTimeIncomeMult);
  const era6FeverBoost = state.hqLevel >= 6 && fever.active ? 1.25 : 1;
  return (
    getBaseIncomeMultiplier(state.upgrades.income, hasVault, hasNeoExchange) *
    tech.shopIncomeMult *
    doc.shopIncomeMult *
    fever.incomeMult *
    era6FeverBoost *
    tech.globalAllBonusMult
  );
}

export function getWarmRadius(state: Readonly<GameState>): number {
  return getEffectiveWarmRadius(state);
}

export function isHqUpgradeReadyToShow(state: Readonly<GameState>): boolean {
  if (state.hqLevel === 1) {
    return checkEra2Requirements(state).allMet;
  }
  if (state.hqLevel >= state.stage.hqEras.length) {
    // Era 6 Apex Project: Neo-Empire Crown Monument (playable 30-min climax before Victory!)
    const hqDef = getStage1HqDef(state.hqLevel);
    return !state.victoryShown && Object.keys(hqDef.upgradeCost).length > 0;
  }
  return true;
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

  // 1. Active base raid (non-camp raiders)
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
        const rem = getRemainingCost(tent1.cost, state.facilities.straw_tent_1.paid);
        const needW = rem.wood ?? 0;
        if (haveWood >= needW) {
          return {
            label: `③ わらテント①の枠に立って建てよう！(🪵${needW})`,
            targetX: tent1.padX,
            targetY: tent1.padY,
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
        const rem = getRemainingCost(camp.cost, state.facilities.branch_camp.paid);
        const needW = rem.wood ?? 0;
        if (haveWood >= Math.min(needW, 4)) {
          return {
            label: `④ 枝拾い小屋を建てて薪集めを自動化しよう (残り🪵${needW})`,
            targetX: camp.padX,
            targetY: camp.padY,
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
        const rem = getRemainingCost(quarry.cost, state.facilities.stone_quarry.paid);
        const needS = rem.stone ?? 0;
        const needW = rem.wood ?? 0;
        if ((needS > 0 && haveStone >= Math.min(needS, 3)) || (needW > 0 && haveWood >= Math.min(needW, 5))) {
          return {
            label: `⑥ 石切り場に資材を運んで建てよう！(🪵${needW} 🪨${needS})`,
            targetX: quarry.padX,
            targetY: quarry.padY,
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
    const rem = getRemainingCost(f.cost, state.facilities[f.id].paid);
    for (const [k, need] of Object.entries(rem)) {
      if (typeof need !== 'number' || need <= 0) continue;
      const have = getTotalItemCount(state.inventory, state.player.carriedStack, k as ItemId);
      if (have >= Math.min(need, k === 'cash' ? 15 : 3)) {
        return {
          label: `${f.shortName}を建設しよう`,
          targetX: f.padX,
          targetY: f.padY,
          kind: 'build',
        };
      }
    }
  }

  // 4. HQ Era Upgrade / Era 6 Crown Monument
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
      targetX: f.padX,
      targetY: f.padY,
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
