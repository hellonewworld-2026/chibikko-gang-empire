import { getBossStageDef } from '../data/characters';
import { getFacilityTierStats } from '../data/facilityUpgrades';
import { getStage1FacilityDef, getStage1HqDef, getZoneForDistance } from '../data/stages/stage1_snowlot';
import { COLD_GEARS } from '../data/tools';
import { computeDoctrineModifiers } from './empire';
import { getFacilityWorldPos } from './facilityPos';
import { getFeverMultipliers } from './fever';
import { isTileWarm, TILE_SIZE, worldToTile, type HeatSource } from './grid';
import { BONFIRE_HEAT_TILES, getBonfireHeatIntensity } from './primitive';
import { computeTechBonuses } from './tech';
import type { GameState } from './types';

export const MAX_COLD_RESIST = 0.92;
export const BASE_WARMTH_RECOVER_PER_SEC = 28;
export const CAMPFIRE_WARMTH_RECOVER_BONUS = 24;
export const BASE_HP_RECOVER_PER_SEC = 9;
export const FROSTBITE_HP_DRAIN_PER_SEC = 9.5;

function hasActiveOperator(state: Readonly<GameState>, facilityId: string): boolean {
  const fs = state.facilities[facilityId as keyof GameState['facilities']];
  if (!fs?.built || fs.damaged) return false;
  return state.henchmen.some(
    (h) => h.assignment.kind === 'operate' && h.assignment.facilityId === facilityId
  );
}

export function getEffectiveWarmRadius(state: Readonly<GameState>): number {
  const hqDef = getStage1HqDef(state.hqLevel);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);

  let clearedTurfBonus = 0;
  for (const obs of state.obstacles) {
    if (obs.cleared) {
      clearedTurfBonus += state.stage.obstacleProfiles[obs.kind].turfBonusRadius;
    }
  }

  return Math.round((hqDef.warmRadius + tech.warmRadiusBonus + clearedTurfBonus) * doc.warmRadiusMult);
}

export function getEffectiveMaxHp(state: Readonly<GameState>): number {
  const boss = getBossStageDef(state.hqLevel);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const defendCount = state.henchmen.filter((h) => h.assignment.kind === 'defend').length;
  const defendHpMult = 1 + Math.min(0.35, defendCount * 0.12);
  return Math.round(
    (boss.baseMaxHp + tech.maxHpBonus) * doc.maxHpMult * tech.globalAllBonusMult * defendHpMult
  );
}

export function getTotalColdResistance(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const gearResist = COLD_GEARS[tech.coldGear].coldResist;
  let tanneryBonus = 0;
  const tanneryFs = state.facilities.tannery;
  if (tanneryFs?.built && !tanneryFs.damaged) {
    const tanneryDef = getStage1FacilityDef('tannery');
    tanneryBonus = tanneryDef
      ? getFacilityTierStats(tanneryDef, tanneryFs.eraTier, hasActiveOperator(state, 'tannery')).coldResistBonus
      : 0.15;
  }
  return Math.min(MAX_COLD_RESIST, gearResist + tech.coldResistBonus + doc.coldResistBonus + tanneryBonus);
}

export function getPlayerDamageReduction(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  return Math.min(0.6, tech.damageReductionBonus);
}

export interface SurvivalTickResult {
  readonly inSnow: boolean;
  readonly frostbiting: boolean;
  readonly fainted: boolean;
  readonly faintCause: 'cold' | 'combat' | null;
  readonly droppedCount: number;
  readonly droppedCash: number;
  readonly zoneId: 1 | 2 | 3 | 4;
}

const FAINT_PENALTY_RATIO = 0.12;
const FAINT_SAFE_FLOOR: Partial<Record<import('../data/items').ItemId, number>> = {
  wood: 10,
  cash: 50,
};

export function updatePlayerSurvival(state: GameState, dt: number): SurvivalTickResult {
  const p = state.player;
  const maxHp = getEffectiveMaxHp(state);
  p.maxHp = maxHp;
  if (p.hp > maxHp) p.hp = maxHp;

  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 5);
  if (p.faintRecoverTimer > 0) p.faintRecoverTimer = Math.max(0, p.faintRecoverTimer - dt);

  const distFromHq = Math.hypot(p.x - state.stage.hqX, p.y - state.stage.hqY);
  const warmRadius = getEffectiveWarmRadius(state);
  const zone = getZoneForDistance(distFromHq, state.stage);
  const tile = worldToTile(state.grid.origin, p.x, p.y);
  const bonfireTiles =
    state.hqLevel === 1
      ? BONFIRE_HEAT_TILES[state.primitive.bonfireLevel]
      : Math.max(BONFIRE_HEAT_TILES[state.primitive.bonfireLevel], warmRadius / TILE_SIZE);
  const intensity = state.hqLevel === 1 ? getBonfireHeatIntensity(state.primitive) : 1;
  const heatSources: HeatSource[] = [
    {
      tx: state.grid.origin.hqTileX,
      ty: state.grid.origin.hqTileY,
      radiusTiles: bonfireTiles,
      intensity,
    },
  ];
  for (const def of state.stage.facilities) {
    const fs = state.facilities[def.id];
    if (!def.heatRadiusTiles || !fs?.built || fs.damaged) continue;
    const pos = getFacilityWorldPos(state, def);
    const t = worldToTile(state.grid.origin, pos.x, pos.y);
    const stats = getFacilityTierStats(def, fs.eraTier, hasActiveOperator(state, def.id));
    heatSources.push({
      tx: t.tx,
      ty: t.ty,
      radiusTiles: stats.heatRadiusTiles,
      intensity: Math.max(0.5, intensity),
    });
  }
  const inSnow = !isTileWarm(state.grid, tile.tx, tile.ty, heatSources);
  const fever = getFeverMultipliers(state.fever);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const coldResist = getTotalColdResistance(state);

  let frostbiting = false;

  if (!inSnow || fever.immuneToCold) {
    const nearCampfire = distFromHq < 150;
    const recoverRate =
      (BASE_WARMTH_RECOVER_PER_SEC + (nearCampfire ? CAMPFIRE_WARMTH_RECOVER_BONUS : 0)) *
      tech.campfireHealMult +
      doc.auraWarmthRegenPerSec;
    p.warmth = Math.min(100, p.warmth + recoverRate * dt);
    p.coldFactor += (0 - p.coldFactor) * Math.min(1, dt * 4);

    if (p.hp > 0 && p.warmth >= 45 && p.hp < maxHp) {
      const hpHeal =
        (BASE_HP_RECOVER_PER_SEC * (nearCampfire ? 1.8 : 1.0) * tech.campfireHealMult) +
        doc.auraHpRegenPerSec;
      p.hp = Math.min(maxHp, p.hp + hpHeal * dt);
    }
  } else {
    const blizzardMult = state.blizzardActiveTimer > 0 ? 1.75 : 1.0;
    const auroraColdMult = state.worldEvent.activeId === 'aurora' ? 0.5 : 1.0;
    const drain =
      zone.coldDrainPerSec *
      state.dayNight.coldMult *
      blizzardMult *
      auroraColdMult *
      (1 - coldResist);
    const netDrain = Math.max(0.4, drain - doc.auraWarmthRegenPerSec * 0.45);
    p.warmth = Math.max(0, p.warmth - netDrain * dt);

    const targetCold = Math.min(1, 0.35 + (1 - p.warmth / 100) * 0.65);
    p.coldFactor += (targetCold - p.coldFactor) * Math.min(1, dt * 3.5);

    if (p.warmth <= 0) {
      frostbiting = true;
      const frostDrain = FROSTBITE_HP_DRAIN_PER_SEC * (1 + (zone.id - 1) * 0.25) * (1 - coldResist * 0.5);
      p.hp = Math.max(0, p.hp - frostDrain * dt);
    } else if (p.hp > 0 && doc.auraHpRegenPerSec > 0 && p.hp < maxHp) {
      p.hp = Math.min(maxHp, p.hp + doc.auraHpRegenPerSec * 0.5 * dt);
    }
  }

  let fainted = false;
  let faintCause: 'cold' | 'combat' | null = null;
  let droppedCount = 0;
  let droppedCash = 0;
  if (p.hp <= 0) {
    fainted = true;
    faintCause = frostbiting || p.warmth <= 5 ? 'cold' : 'combat';
    p.carriedStack.length = 0;

    // Era Boss challenge is zero-loss (player keeps all materials & progress, retries cleanly from HQ pad)
    const skipFaintPenalty = state.eraBoss.phase === 'active';
    if (!skipFaintPenalty) {
      // Modest, fair knockdown penalty: lose 12% of excess resources (never below safe floor)
      const keys = Object.keys(state.inventory) as Array<import('../data/items').ItemId>;
      for (const k of keys) {
        const cur = state.inventory[k] ?? 0;
        const floor = FAINT_SAFE_FLOOR[k] ?? 0;
        const reducible = Math.max(0, cur - floor);
        if (reducible <= 0) continue;
        const rawLoss = Math.floor(cur * FAINT_PENALTY_RATIO);
        const cap = k === 'cash' ? 1200 : 80;
        const loss = Math.min(reducible, Math.min(cap, rawLoss));
        if (loss > 0) {
          state.inventory[k] = cur - loss;
          if (k === 'cash') {
            droppedCash += loss;
          } else {
            droppedCount += loss;
          }
        }
      }
    }

    p.x = state.stage.playerSpawnX;
    p.y = state.stage.playerSpawnY;
    p.vx = 0;
    p.vy = 0;
    p.hp = Math.round(maxHp * 0.8);
    p.warmth = 85;
    p.coldFactor = 0;
    p.faintRecoverTimer = 3.2;
    state.screenShake = Math.max(state.screenShake, 8);

    // Push any raiders hugging HQ spawn safely outward to prevent spawn-camping
    for (const r of state.raiders) {
      const dx = r.x - p.x;
      const dy = r.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 185) {
        const ang = d > 1 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        r.x = p.x + Math.cos(ang) * 210;
        r.y = p.y + Math.sin(ang) * 210;
      }
    }
  }

  return { inSnow, frostbiting, fainted, faintCause, droppedCount, droppedCash, zoneId: zone.id };
}

export function applyDamageToPlayer(state: GameState, rawDamage: number): number {
  if (state.player.faintRecoverTimer > 0) return 0;
  const dr = getPlayerDamageReduction(state);
  const dmg = Math.max(1, Math.round(rawDamage * (1 - dr)));
  state.player.hp = Math.max(0, state.player.hp - dmg);
  state.player.hitFlash = 1;
  return dmg;
}
