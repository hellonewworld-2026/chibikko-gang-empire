import {
  FACILITIES,
  HQ_LEVELS,
  HQ_PAD_X,
  HQ_PAD_Y,
  HQ_X,
  HQ_Y,
  INITIAL_NODE_POSITIONS,
  SAVE_STORAGE_KEY,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  getFacilityDef,
  getHqDef,
} from './config';
import type {
  FacilityState,
  GameState,
  Henchman,
  ResourceNode,
  Snowflake,
} from './types';

function createInitialNodes(): ResourceNode[] {
  return INITIAL_NODE_POSITIONS.map((cfg, idx) => {
    const isTimber = cfg.kind === 'timber';
    return {
      id: `node_${idx}`,
      x: cfg.x,
      y: cfg.y,
      kind: cfg.kind,
      hp: isTimber ? 5 : 3,
      maxHp: isTimber ? 5 : 3,
      respawnTimer: 0,
      maxRespawn: isTimber ? 10 : 7,
      hitShake: 0,
      woodYield: isTimber ? 5 : 3,
      cashYield: 0,
      zone: cfg.zone,
    };
  });
}

function createInitialFacilities(): Record<string, FacilityState> {
  const map: Record<string, FacilityState> = {};
  for (const def of FACILITIES) {
    map[def.id] = {
      id: def.id,
      built: false,
      paidWood: 0,
      paidCash: 0,
      buildPopAnim: 0,
      cycleTimer: 0,
      turretCooldown: 0,
      turretAngle: 0,
      cashPileX: def.x + 56,
      cashPileY: def.y + 38,
      pendingCash: 0,
      pendingWood: 0,
      flashTimer: 0,
    };
  }
  return map;
}

function createSnowflakes(): Snowflake[] {
  const list: Snowflake[] = [];
  for (let i = 0; i < 90; i++) {
    list.push({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      r: 1.5 + Math.random() * 2.8,
      speedY: 22 + Math.random() * 32,
      driftX: -12 + Math.random() * 24,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

export function spawnHenchmanForFacility(state: GameState, facilityId: string): void {
  const def = getFacilityDef(facilityId);
  if (!def || (def.kind !== 'henchman' && def.kind !== 'bodyguard')) return;
  if (state.henchmen.some((h) => h.id === facilityId)) return;

  const isGuard = def.kind === 'bodyguard';
  const h: Henchman = {
    id: facilityId,
    name: def.npcName ?? '子分',
    role: isGuard ? 'bodyguard' : 'hauler',
    x: def.padX,
    y: def.padY,
    homeX: def.padX,
    homeY: def.padY,
    vx: 0,
    vy: 0,
    facing: 1,
    walkPhase: Math.random() * 6,
    swingAnim: 0,
    capColor: def.npcCapColor ?? '#2563eb',
    carriedWood: 0,
    maxCarry: 6,
    actionCooldown: 0,
    state: 'idle',
    targetNodeId: null,
    targetRaiderId: null,
  };
  state.henchmen.push(h);
}

export function createInitialState(): GameState {
  return {
    time: 0,
    wood: 0,
    stashWood: 0,
    cash: 0,
    totalCashEarned: 0,
    hqLevel: 1,
    hqPaidWood: 0,
    hqPaidCash: 0,
    hqPopAnim: 0,
    victoryShown: false,
    endlessMode: false,

    player: {
      x: HQ_X,
      y: HQ_Y + 75,
      vx: 0,
      vy: 0,
      facing: 1,
      walkPhase: 0,
      swingAnim: 0,
      harvestCooldown: 0,
      attackCooldown: 0,
      payCooldown: 0,
      carriedWood: 0,
      visualCashStack: 0,
      coldFactor: 0,
      stackSwayX: 0,
      stackSwayY: 0,
    },
    upgrades: {
      speed: 0,
      carry: 0,
      power: 0,
      income: 0,
    },
    facilities: createInitialFacilities(),
    nodes: createInitialNodes(),
    pickups: [],
    flyingItems: [],
    particles: [],
    floatingTexts: [],
    projectiles: [],
    customers: [],
    henchmen: [],
    raiders: [],
    snowflakes: createSnowflakes(),

    raidTimer: 48,
    raidWave: 0,
    raidBannerTimer: 0,
    blizzardTimer: 55,
    blizzardActiveTimer: 0,
    goldenCrateTimer: 26,
    screenShake: 0,
    payComboPitch: 0,
    payComboDecay: 0,

    camX: HQ_X,
    camY: HQ_Y + 40,
    camZoom: 1,
    nextEntityId: 1,
  };
}

export function getPlayerMaxCarry(state: GameState): number {
  return 14 + state.upgrades.carry * 6;
}

export function getPlayerSpeed(state: GameState): number {
  return 215 + state.upgrades.speed * 22;
}

export function getHarvestPower(state: GameState): number {
  return 1 + state.upgrades.power * 0.55;
}

export function getIncomeMultiplier(state: GameState): number {
  const vaultBonus = state.facilities['gold_vault']?.built ? 0.3 : 0;
  return 1 + state.upgrades.income * 0.2 + vaultBonus;
}

export function getWarmRadius(state: GameState): number {
  return getHqDef(state.hqLevel).warmRadius;
}

export function isHqUpgradeReadyToShow(state: GameState): boolean {
  if (state.hqLevel >= HQ_LEVELS.length) return false;
  if (state.hqLevel === 1) {
    // Show HQ upgrade once lemonade stand is built
    return Boolean(state.facilities['lemonade_stand']?.built);
  }
  return true;
}

export interface ObjectiveHint {
  label: string;
  targetX: number;
  targetY: number;
  kind: 'build' | 'hq' | 'wood' | 'cash' | 'raider' | 'done';
}

export function getNextObjective(state: GameState): ObjectiveHint {
  // 1. If raiders are attacking, point to closest raider!
  if (state.raiders.length > 0) {
    let best = state.raiders[0];
    let bestD = Infinity;
    for (const r of state.raiders) {
      const d = Math.hypot(r.x - state.player.x, r.y - state.player.y);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return {
      label: 'ライバル団を追い払え！',
      targetX: best.x,
      targetY: best.y,
      kind: 'raider',
    };
  }

  // 2. If there is an unlocked unbuilt facility, prioritize cheapest/first affordable or next in tier
  const unlockedUnbuilt = FACILITIES.filter(
    (f) => f.unlockHqLevel <= state.hqLevel && !state.facilities[f.id].built
  );

  // Check if player can build HQ upgrade right now or if current tier has key facility first
  const hqDef = getHqDef(state.hqLevel);
  const hqNeedWood = Math.max(0, hqDef.upgradeWood - state.hqPaidWood);
  const hqNeedCash = Math.max(0, hqDef.upgradeCash - state.hqPaidCash);

  // Step 1 special tutorial guidance: Lemonade Stand first!
  const lemonade = FACILITIES.find((f) => f.id === 'lemonade_stand')!;
  if (!state.facilities[lemonade.id].built) {
    const needW = Math.max(0, lemonade.costWood - state.facilities[lemonade.id].paidWood);
    if (state.wood >= needW) {
      return {
        label: `レモネード屋台を建てよう！(🪵${needW})`,
        targetX: lemonade.padX,
        targetY: lemonade.padY,
        kind: 'build',
      };
    }
    const nearestNode = findNearestWoodNode(state);
    if (nearestNode) {
      return {
        label: `木箱を叩いて廃材を集めよう (${state.wood}/${needW})`,
        targetX: nearestNode.x,
        targetY: nearestNode.y,
        kind: 'wood',
      };
    }
  }

  // If there's a big pile of pending cash waiting, guide to pick it up if cash is needed
  const bigCashFacility = FACILITIES.find(
    (f) => state.facilities[f.id].built && state.facilities[f.id].pendingCash >= 12
  );

  // If any unlocked facility can be contributed to right now
  for (const f of unlockedUnbuilt) {
    const fs = state.facilities[f.id];
    const remW = Math.max(0, f.costWood - fs.paidWood);
    const remC = Math.max(0, f.costCash - fs.paidCash);
    if ((remW > 0 && state.wood >= Math.min(remW, 4)) || (remC > 0 && state.cash >= Math.min(remC, 15))) {
      return {
        label: `${f.shortName}を建設しよう`,
        targetX: f.padX,
        targetY: f.padY,
        kind: 'build',
      };
    }
  }

  // Check HQ upgrade
  if (isHqUpgradeReadyToShow(state)) {
    if (
      (hqNeedWood > 0 && state.wood >= Math.min(hqNeedWood, 6)) ||
      (hqNeedCash > 0 && state.cash >= Math.min(hqNeedCash, 20))
    ) {
      const nextTitle = getHqDef(state.hqLevel + 1).title;
      return {
        label: `アジト強化 → ${nextTitle}`,
        targetX: HQ_PAD_X,
        targetY: HQ_PAD_Y,
        kind: 'hq',
      };
    }
  }

  if (bigCashFacility) {
    const fs = state.facilities[bigCashFacility.id];
    return {
      label: `店のキャッシュを回収しよう (💵+${Math.floor(fs.pendingCash)})`,
      targetX: fs.cashPileX,
      targetY: fs.cashPileY,
      kind: 'cash',
    };
  }

  // Otherwise guide to either next unlocked facility's missing resource or HQ upgrade
  if (unlockedUnbuilt.length > 0) {
    const f = unlockedUnbuilt[0];
    const fs = state.facilities[f.id];
    const remW = Math.max(0, f.costWood - fs.paidWood);
    const remC = Math.max(0, f.costCash - fs.paidCash);
    if (remW > state.wood) {
      const node = findNearestWoodNode(state);
      if (node) {
        return {
          label: `${f.shortName}用に廃材を集めよう (あと🪵${remW - state.wood})`,
          targetX: node.x,
          targetY: node.y,
          kind: 'wood',
        };
      }
    }
    return {
      label: `次の目標: ${f.shortName} (🪵${remW} 💵${remC})`,
      targetX: f.padX,
      targetY: f.padY,
      kind: 'build',
    };
  }

  if (state.hqLevel < HQ_LEVELS.length) {
    const nextTitle = getHqDef(state.hqLevel + 1).title;
    if (hqNeedWood > state.wood) {
      const node = findNearestWoodNode(state);
      if (node) {
        return {
          label: `帝国拡大のため廃材を集めよう (あと🪵${hqNeedWood - state.wood})`,
          targetX: node.x,
          targetY: node.y,
          kind: 'wood',
        };
      }
    }
    return {
      label: `アジトを強化 → ${nextTitle}`,
      targetX: HQ_PAD_X,
      targetY: HQ_PAD_Y,
      kind: 'hq',
    };
  }

  return {
    label: '黄金のちびっこ帝国、完全制覇！',
    targetX: HQ_X,
    targetY: HQ_Y,
    kind: 'done',
  };
}

function findNearestWoodNode(state: GameState): ResourceNode | null {
  let best: ResourceNode | null = null;
  let bestDist = Infinity;
  for (const n of state.nodes) {
    if (n.respawnTimer > 0) continue;
    const d = Math.hypot(n.x - state.player.x, n.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

interface SavedData {
  wood: number;
  stashWood: number;
  carriedWood: number;
  cash: number;
  totalCashEarned: number;
  hqLevel: number;
  hqPaidWood: number;
  hqPaidCash: number;
  victoryShown: boolean;
  endlessMode: boolean;
  upgrades: GameState['upgrades'];
  facilities: Record<
    string,
    {
      built: boolean;
      paidWood: number;
      paidCash: number;
      pendingCash: number;
      pendingWood: number;
    }
  >;
}

export function saveGame(state: GameState): void {
  try {
    const facilities: SavedData['facilities'] = {};
    for (const [id, fs] of Object.entries(state.facilities)) {
      facilities[id] = {
        built: fs.built,
        paidWood: fs.paidWood,
        paidCash: fs.paidCash,
        pendingCash: fs.pendingCash,
        pendingWood: fs.pendingWood,
      };
    }
    const payload: SavedData = {
      wood: state.wood,
      stashWood: state.stashWood,
      carriedWood: state.player.carriedWood,
      cash: state.cash,
      totalCashEarned: state.totalCashEarned,
      hqLevel: state.hqLevel,
      hqPaidWood: state.hqPaidWood,
      hqPaidCash: state.hqPaidCash,
      victoryShown: state.victoryShown,
      endlessMode: state.endlessMode,
      upgrades: { ...state.upgrades },
      facilities,
    };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGame(): GameState {
  const state = createInitialState();
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return state;
    const data = JSON.parse(raw) as Partial<SavedData>;
    if (typeof data.hqLevel !== 'number') return state;

    state.stashWood = Math.max(0, Math.floor(data.stashWood ?? 0));
    state.player.carriedWood = Math.max(0, Math.floor(data.carriedWood ?? 0));
    state.wood = state.stashWood + state.player.carriedWood;
    state.cash = Math.max(0, Math.floor(data.cash ?? 0));
    state.totalCashEarned = Math.max(0, Math.floor(data.totalCashEarned ?? 0));
    state.hqLevel = Math.min(HQ_LEVELS.length, Math.max(1, data.hqLevel));
    state.hqPaidWood = Math.max(0, Math.floor(data.hqPaidWood ?? 0));
    state.hqPaidCash = Math.max(0, Math.floor(data.hqPaidCash ?? 0));
    state.victoryShown = Boolean(data.victoryShown);
    state.endlessMode = Boolean(data.endlessMode);

    if (data.upgrades) {
      state.upgrades.speed = data.upgrades.speed ?? 0;
      state.upgrades.carry = data.upgrades.carry ?? 0;
      state.upgrades.power = data.upgrades.power ?? 0;
      state.upgrades.income = data.upgrades.income ?? 0;
    }

    if (data.facilities) {
      for (const def of FACILITIES) {
        const saved = data.facilities[def.id];
        if (!saved) continue;
        const target = state.facilities[def.id];
        target.built = Boolean(saved.built);
        target.paidWood = Math.max(0, Math.floor(saved.paidWood ?? 0));
        target.paidCash = Math.max(0, Math.floor(saved.paidCash ?? 0));
        target.pendingCash = Math.max(0, saved.pendingCash ?? 0);
        target.pendingWood = Math.max(0, saved.pendingWood ?? 0);
        if (target.built && (def.kind === 'henchman' || def.kind === 'bodyguard')) {
          spawnHenchmanForFacility(state, def.id);
        }
      }
    }
  } catch {
    return createInitialState();
  }
  return state;
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
