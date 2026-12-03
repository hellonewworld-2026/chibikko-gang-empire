import type { FacilityTierStats } from './facilityUpgrades';
import type { ItemCostMap, ItemId } from './items';
import type { EraLevel, FacilityDef, FacilityId } from './stages/types';

export const TOWER_BRANCHES = ['rapid', 'frost', 'sniper'] as const;
export type TowerBranch = (typeof TOWER_BRANCHES)[number];
export type TowerLevel = 1 | 2 | 3;

export const TOWER_FACILITY_IDS: readonly FacilityId[] = [
  'watch_tower',
  'turret_west',
  'turret_east',
  'laser_turret_north',
  'orbital_beacon',
] as const;

const TOWER_FACILITY_SET: ReadonlySet<FacilityId> = new Set(TOWER_FACILITY_IDS);

export function isTowerFacilityId(id: string): id is FacilityId {
  return TOWER_FACILITY_SET.has(id as FacilityId);
}

export interface TowerBranchSpec {
  readonly branch: TowerBranch;
  readonly level: TowerLevel;
  readonly icon: string;
  readonly nameJa: string;
  readonly shortBadgeJa: string;
  readonly intervalMult: number;
  readonly damageMult: number;
  readonly rangeMult: number;
  readonly projectileSpeed: number;
  readonly splashRadius: number;
  readonly slowRatio: number;
  readonly slowDuration: number;
  readonly color: string;
  readonly summaryJa: string;
}

const RAPID_TABLE: readonly [number, number, number][] = [
  // [intervalMult, damageMult, rangeMult]
  [0.55, 0.85, 1.0],
  [0.47, 0.98, 1.05],
  [0.4, 1.12, 1.1],
];

const FROST_TABLE: readonly [number, number, number, number, number, number][] = [
  // [intervalMult, damageMult, rangeMult, splashRadius, slowRatio, slowDuration]
  [1.05, 0.95, 1.05, 70, 0.4, 2.5],
  [0.98, 1.1, 1.12, 88, 0.48, 3.2],
  [0.9, 1.25, 1.18, 105, 0.55, 4.0],
];

const SNIPER_TABLE: readonly [number, number, number][] = [
  // [intervalMult, damageMult, rangeMult]
  [1.35, 1.8, 1.35],
  [1.28, 2.25, 1.48],
  [1.2, 2.8, 1.6],
];

export const TOWER_BRANCH_META: Readonly<
  Record<TowerBranch, { readonly icon: string; readonly nameJa: string; readonly color: string; readonly descJa: string }>
> = {
  rapid: {
    icon: '⚡',
    nameJa: '連射型',
    color: '#facc15',
    descJa: '攻撃間隔0.55〜0.40倍・高速弾で雑魚を一掃',
  },
  frost: {
    icon: '❄️',
    nameJa: '氷結スロウ型',
    color: '#38bdf8',
    descJa: '範囲70〜105pxスプラッシュ＆敵移動40〜55%低下',
  },
  sniper: {
    icon: '🎯',
    nameJa: '長距離砲',
    color: '#f43f5e',
    descJa: '射程+35〜60%＆単発火力1.8〜2.8倍の強敵特効',
  },
};

export function getTowerBranchSpec(branch: TowerBranch, level: TowerLevel): TowerBranchSpec {
  const idx = Math.max(0, Math.min(2, level - 1));
  const meta = TOWER_BRANCH_META[branch];
  if (branch === 'rapid') {
    const [intervalMult, damageMult, rangeMult] = RAPID_TABLE[idx];
    return {
      branch,
      level,
      icon: meta.icon,
      nameJa: meta.nameJa,
      shortBadgeJa: `⚡Lv${level}`,
      intervalMult,
      damageMult,
      rangeMult,
      projectileSpeed: 740,
      splashRadius: 0,
      slowRatio: 0,
      slowDuration: 0,
      color: meta.color,
      summaryJa: `間隔×${intervalMult.toFixed(2)} / 火力×${damageMult.toFixed(2)} / 射程+${Math.round((rangeMult - 1) * 100)}%`,
    };
  }
  if (branch === 'frost') {
    const [intervalMult, damageMult, rangeMult, splashRadius, slowRatio, slowDuration] = FROST_TABLE[idx];
    return {
      branch,
      level,
      icon: meta.icon,
      nameJa: meta.nameJa,
      shortBadgeJa: `❄️Lv${level}`,
      intervalMult,
      damageMult,
      rangeMult,
      projectileSpeed: 520,
      splashRadius,
      slowRatio,
      slowDuration,
      color: meta.color,
      summaryJa: `範囲${splashRadius}px / スロウ${Math.round(slowRatio * 100)}%(${slowDuration.toFixed(1)}s)`,
    };
  }
  const [intervalMult, damageMult, rangeMult] = SNIPER_TABLE[idx];
  return {
    branch,
    level,
    icon: meta.icon,
    nameJa: meta.nameJa,
    shortBadgeJa: `🎯Lv${level}`,
    intervalMult,
    damageMult,
    rangeMult,
    projectileSpeed: 920,
    splashRadius: 0,
    slowRatio: 0,
    slowDuration: 0,
    color: meta.color,
    summaryJa: `射程+${Math.round((rangeMult - 1) * 100)}% / 単発火力×${damageMult.toFixed(2)}`,
  };
}

export interface EffectiveTowerStats {
  readonly damage: number;
  readonly range: number;
  readonly cycleTime: number;
  readonly projectileSpeed: number;
  readonly splashRadius: number;
  readonly slowRatio: number;
  readonly slowDuration: number;
  readonly branchSpec: TowerBranchSpec | null;
}

export function computeEffectiveTowerStats(
  tierStats: Readonly<FacilityTierStats>,
  branch: TowerBranch | null,
  level: TowerLevel
): EffectiveTowerStats {
  if (!branch) {
    return {
      damage: tierStats.damage,
      range: tierStats.range,
      cycleTime: tierStats.cycleTime,
      projectileSpeed: 500,
      splashRadius: 0,
      slowRatio: 0,
      slowDuration: 0,
      branchSpec: null,
    };
  }
  const spec = getTowerBranchSpec(branch, level);
  return {
    damage: Math.max(1, Math.round(tierStats.damage * spec.damageMult)),
    range: Math.round(tierStats.range * spec.rangeMult),
    cycleTime: Math.max(0.22, Number((tierStats.cycleTime * spec.intervalMult).toFixed(3))),
    projectileSpeed: spec.projectileSpeed,
    splashRadius: spec.splashRadius,
    slowRatio: spec.slowRatio,
    slowDuration: spec.slowDuration,
    branchSpec: spec,
  };
}

export interface TowerUpgradePlan {
  readonly actionType: 'select' | 'upgrade' | 'switch';
  readonly targetBranch: TowerBranch;
  readonly targetLevel: TowerLevel;
  readonly cost: ItemCostMap;
}

/**
 * Computes upgrade / branch-switch cost for a tower facility scaled by base Era & target level.
 * Returns null only if already at max Lv.3 of the exact same branch.
 */
export function getTowerUpgradePlan(
  def: Readonly<FacilityDef>,
  targetBranch: TowerBranch,
  currentBranch: TowerBranch | null,
  currentLevel: TowerLevel,
  hqLevel: EraLevel
): TowerUpgradePlan | null {
  if (!isTowerFacilityId(def.id)) return null;

  const isSameBranch = currentBranch === targetBranch;
  if (isSameBranch && currentLevel >= 3) {
    return null;
  }

  const actionType: TowerUpgradePlan['actionType'] =
    currentBranch === null ? 'select' : isSameBranch ? 'upgrade' : 'switch';

  const targetLevel: TowerLevel =
    currentBranch === null
      ? 1
      : isSameBranch
      ? (Math.min(3, currentLevel + 1) as TowerLevel)
      : currentLevel;

  const costMult =
    actionType === 'switch'
      ? 0.35
      : targetLevel === 1
      ? 0.55
      : targetLevel === 2
      ? 0.9
      : 1.45;

  const cost: Partial<Record<ItemId, number>> = {};
  for (const [k, v] of Object.entries(def.cost)) {
    if (typeof v !== 'number' || v <= 0) continue;
    cost[k as ItemId] = Math.max(2, Math.ceil(v * costMult));
  }

  // Ensure branch specializations have lightweight meaningful era spice in higher eras
  if (targetLevel >= 2 && hqLevel >= 3 && (cost.scrap ?? 0) === 0 && !cost.ice) {
    cost.stone = (cost.stone ?? 0) + 10 * targetLevel;
  }
  if (targetLevel >= 3 && hqLevel >= 4 && (cost.scrap ?? 0) === 0) {
    cost.scrap = 18;
  }

  return {
    actionType,
    targetBranch,
    targetLevel,
    cost,
  };
}
