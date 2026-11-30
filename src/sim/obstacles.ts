import type { CarryItemId } from '../data/items';
import type { ToolTier } from '../data/tools';
import { addCarriedOrStash } from './stack';
import type { GameState, ObstacleState } from './types';

export interface ObstacleHitResult {
  readonly blocked: boolean;
  readonly requiredTier: ToolTier;
  readonly clearedNow: boolean;
  readonly rewards: Partial<Record<CarryItemId, number>>;
  readonly cashReward: number;
}

export function findNearestObstacle(
  state: Readonly<GameState>,
  x: number,
  y: number,
  reachPad = 42
): ObstacleState | null {
  let best: ObstacleState | null = null;
  let bestDist = Infinity;
  for (const obs of state.obstacles) {
    if (obs.cleared) continue;
    const dist = Math.hypot(obs.x - x, obs.y - y);
    if (dist <= obs.radius + reachPad && dist < bestDist) {
      bestDist = dist;
      best = obs;
    }
  }
  return best;
}

export function hitObstacle(
  state: GameState,
  obs: ObstacleState,
  damage: number,
  playerToolTier: ToolTier,
  maxCarry: number
): ObstacleHitResult {
  if (obs.cleared) {
    return {
      blocked: false,
      requiredTier: obs.requiredTier,
      clearedNow: false,
      rewards: {},
      cashReward: 0,
    };
  }

  if (playerToolTier < obs.requiredTier) {
    obs.hitShake = 0.6;
    obs.lockedWarnTimer = 2.0;
    return {
      blocked: true,
      requiredTier: obs.requiredTier,
      clearedNow: false,
      rewards: {},
      cashReward: 0,
    };
  }

  obs.hp -= Math.max(0.5, damage);
  obs.hitShake = 1;

  if (obs.hp > 0) {
    return {
      blocked: false,
      requiredTier: obs.requiredTier,
      clearedNow: false,
      rewards: {},
      cashReward: 0,
    };
  }

  obs.hp = 0;
  obs.cleared = true;
  state.groundCacheDirty = true;

  const profile = state.stage.obstacleProfiles[obs.kind];
  for (const [k, amount] of Object.entries(profile.rewardItems)) {
    if (typeof amount === 'number' && amount > 0) {
      addCarriedOrStash(
        state.player.carriedStack,
        state.inventory,
        k as CarryItemId,
        amount,
        maxCarry
      );
    }
  }

  if (profile.rewardCash > 0) {
    state.inventory.cash += profile.rewardCash;
    state.totalCashEarned += profile.rewardCash;
  }

  // Clearing obstacles also advances industrial pioneering spirit
  state.empire.scores.industry += obs.kind === 'snow_pile' ? 6 : obs.kind === 'rubble' ? 12 : 18;

  return {
    blocked: false,
    requiredTier: obs.requiredTier,
    clearedNow: true,
    rewards: profile.rewardItems,
    cashReward: profile.rewardCash,
  };
}

export function resolveObstacleCollision(state: GameState, entityRadius = 18): void {
  const p = state.player;
  for (const obs of state.obstacles) {
    if (obs.cleared) continue;
    const dx = p.x - obs.x;
    const dy = p.y - obs.y;
    const dist = Math.hypot(dx, dy);
    const minDist = obs.radius + entityRadius;
    if (dist < minDist && dist > 0.001) {
      p.x = obs.x + (dx / dist) * minDist;
      p.y = obs.y + (dy / dist) * minDist;
    }
  }
}
