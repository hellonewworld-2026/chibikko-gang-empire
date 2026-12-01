import { getBossStageDef } from '../data/characters';
import { getStage1HqDef, getZoneForDistance } from '../data/stages/stage1_snowlot';
import { COLD_GEARS } from '../data/tools';
import { computeDoctrineModifiers } from './empire';
import { getFeverMultipliers } from './fever';
import { isTileWarm, TILE_SIZE, worldToTile, type HeatSource } from './grid';
import { BONFIRE_HEAT_TILES, getBonfireHeatIntensity } from './primitive';
import { dropStackFractionOnFaint } from './stack';
import { computeTechBonuses } from './tech';
import type { GameState } from './types';

export const MAX_COLD_RESIST = 0.92;
export const BASE_WARMTH_RECOVER_PER_SEC = 28;
export const CAMPFIRE_WARMTH_RECOVER_BONUS = 24;
export const BASE_HP_RECOVER_PER_SEC = 9;
export const FROSTBITE_HP_DRAIN_PER_SEC = 9.5;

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
  return Math.round((boss.baseMaxHp + tech.maxHpBonus) * doc.maxHpMult * tech.globalAllBonusMult);
}

export function getTotalColdResistance(state: Readonly<GameState>): number {
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const gearResist = COLD_GEARS[tech.coldGear].coldResist;
  const tanneryBonus = state.facilities.tannery?.built ? 0.2 : 0;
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
  readonly droppedCount: number;
  readonly zoneId: 1 | 2 | 3 | 4;
}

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
    if (!def.heatRadiusTiles || !state.facilities[def.id]?.built) continue;
    const t = worldToTile(state.grid.origin, def.x, def.y);
    heatSources.push({
      tx: t.tx,
      ty: t.ty,
      radiusTiles: def.heatRadiusTiles,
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

    if (p.warmth >= 45 && p.hp < maxHp) {
      const hpHeal =
        (BASE_HP_RECOVER_PER_SEC * (nearCampfire ? 1.8 : 1.0) * tech.campfireHealMult) +
        doc.auraHpRegenPerSec;
      p.hp = Math.min(maxHp, p.hp + hpHeal * dt);
    }
  } else {
    const blizzardMult = state.blizzardActiveTimer > 0 ? 1.75 : 1.0;
    const drain =
      zone.coldDrainPerSec *
      state.dayNight.coldMult *
      blizzardMult *
      (1 - coldResist);
    const netDrain = Math.max(0.4, drain - doc.auraWarmthRegenPerSec * 0.45);
    p.warmth = Math.max(0, p.warmth - netDrain * dt);

    const targetCold = Math.min(1, 0.35 + (1 - p.warmth / 100) * 0.65);
    p.coldFactor += (targetCold - p.coldFactor) * Math.min(1, dt * 3.5);

    if (p.warmth <= 0) {
      frostbiting = true;
      const frostDrain = FROSTBITE_HP_DRAIN_PER_SEC * (1 + (zone.id - 1) * 0.25) * (1 - coldResist * 0.5);
      p.hp = Math.max(0, p.hp - frostDrain * dt);
    } else if (doc.auraHpRegenPerSec > 0 && p.hp < maxHp) {
      p.hp = Math.min(maxHp, p.hp + doc.auraHpRegenPerSec * 0.5 * dt);
    }
  }

  let fainted = false;
  let droppedCount = 0;
  if (p.hp <= 0) {
    fainted = true;
    const dropped = dropStackFractionOnFaint(p.carriedStack, 0.5);
    droppedCount = dropped.length;
    p.x = state.stage.playerSpawnX;
    p.y = state.stage.playerSpawnY;
    p.vx = 0;
    p.vy = 0;
    p.hp = Math.round(maxHp * 0.75);
    p.warmth = 85;
    p.coldFactor = 0;
    p.faintRecoverTimer = 2.0;
    state.screenShake = Math.max(state.screenShake, 8);
  }

  return { inSnow, frostbiting, fainted, droppedCount, zoneId: zone.id };
}

export function applyDamageToPlayer(state: GameState, rawDamage: number): number {
  if (state.player.faintRecoverTimer > 0) return 0;
  const dr = getPlayerDamageReduction(state);
  const dmg = Math.max(1, Math.round(rawDamage * (1 - dr)));
  state.player.hp = Math.max(0, state.player.hp - dmg);
  state.player.hitFlash = 1;
  return dmg;
}
