import type { CarryItemId } from '../data/items';
import { getItemDef } from '../data/items';
import { tileToWorldCenter } from './grid';
import { isWorldPosRevealed } from './primitive';
import { spawnCelebrationConfetti, spawnFloatingText, spawnParticles } from './effects';
import { computeDoctrineModifiers } from './empire';
import { registerFeverAction } from './fever';
import { applyDamageToPlayer } from './survival';
import type { GameState, SimCallbacks, WildAnimal, WildlifeSpecies } from './types';

export interface WildlifeSpeciesDef {
  readonly id: WildlifeSpecies;
  readonly name: string;
  readonly spriteId: `animal_${WildlifeSpecies}`;
  readonly maxHp: number;
  readonly speed: number;
  readonly fleeSpeed: number;
  readonly behavior: 'timid' | 'defensive' | 'predator';
  readonly attackDamage: number;
  readonly attackRange: number;
  readonly attackCooldown: number;
  readonly drops: Readonly<Partial<Record<CarryItemId, number>>>;
  readonly minTutorialStep: number;
  readonly minChapter: number;
  readonly minRingDistTiles: number;
  readonly radius: number;
  readonly color: string;
}

export const WILDLIFE_SPECIES: readonly WildlifeSpecies[] = [
  'rabbit',
  'boar',
  'wolf',
  'mammoth',
] as const;

export const WILDLIFE_DEFS: Readonly<Record<WildlifeSpecies, WildlifeSpeciesDef>> = {
  rabbit: {
    id: 'rabbit',
    name: '雪ウサギ',
    spriteId: 'animal_rabbit',
    maxHp: 24,
    speed: 62,
    fleeSpeed: 122,
    behavior: 'timid',
    attackDamage: 0,
    attackRange: 0,
    attackCooldown: 1.5,
    drops: { meat: 3, fur: 2 },
    minTutorialStep: 4,
    minChapter: 0,
    minRingDistTiles: 2.8,
    radius: 14,
    color: '#f8fafc',
  },
  boar: {
    id: 'boar',
    name: '雪イノシシ',
    spriteId: 'animal_boar',
    maxHp: 56,
    speed: 58,
    fleeSpeed: 98,
    behavior: 'defensive',
    attackDamage: 6,
    attackRange: 38,
    attackCooldown: 1.25,
    drops: { meat: 5, fur: 3 },
    minTutorialStep: 5,
    minChapter: 1,
    minRingDistTiles: 3.1,
    radius: 18,
    color: '#92400e',
  },
  wolf: {
    id: 'wolf',
    name: '氷オオカミ',
    spriteId: 'animal_wolf',
    maxHp: 84,
    speed: 74,
    fleeSpeed: 118,
    behavior: 'predator',
    attackDamage: 10,
    attackRange: 42,
    attackCooldown: 1.05,
    drops: { meat: 4, fur: 5 },
    minTutorialStep: 7,
    minChapter: 2,
    minRingDistTiles: 4.5,
    radius: 19,
    color: '#94a3b8',
  },
  mammoth: {
    id: 'mammoth',
    name: '子マンモス',
    spriteId: 'animal_mammoth',
    maxHp: 175,
    speed: 48,
    fleeSpeed: 82,
    behavior: 'defensive',
    attackDamage: 14,
    attackRange: 48,
    attackCooldown: 1.4,
    drops: { meat: 10, fur: 8 },
    minTutorialStep: 7,
    minChapter: 2,
    minRingDistTiles: 5.5,
    radius: 24,
    color: '#78350f',
  },
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pickSpeciesForTile(state: Readonly<GameState>, distTiles: number): WildlifeSpecies {
  const prim = state.primitive;
  const candidates: WildlifeSpecies[] = [];
  for (const sp of WILDLIFE_SPECIES) {
    const def = WILDLIFE_DEFS[sp];
    if (prim.tutorialStep >= def.minTutorialStep && prim.chapter >= def.minChapter && distTiles >= def.minRingDistTiles) {
      candidates.push(sp);
    }
  }
  if (candidates.length === 0) return 'rabbit';
  // Weight slightly toward common prey (rabbit/boar) over rare mammoth
  const roll = Math.random();
  if (candidates.includes('mammoth') && roll < 0.14) return 'mammoth';
  if (candidates.includes('wolf') && roll < 0.36) return 'wolf';
  if (candidates.includes('boar') && roll < 0.72) return 'boar';
  return candidates[0];
}

export function spawnWildAnimal(
  state: GameState,
  species: WildlifeSpecies,
  x: number,
  y: number
): WildAnimal {
  const def = WILDLIFE_DEFS[species];
  const animal: WildAnimal = {
    id: state.nextEntityId++,
    species,
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    hp: def.maxHp,
    maxHp: def.maxHp,
    facing: Math.random() < 0.5 ? 1 : -1,
    facingVisual: 1,
    moveAngle: Math.PI / 2,
    walkPhase: Math.random() * 6,
    hitFlash: 0,
    knockbackX: 0,
    knockbackY: 0,
    attackCooldown: 0,
    wanderTimer: 0.6 + Math.random() * 2.4,
    wanderTargetX: x,
    wanderTargetY: y,
    provokedTimer: 0,
  };
  state.wildlife.push(animal);
  return animal;
}

export function updateWildlife(
  state: GameState,
  dt: number,
  cb?: SimCallbacks
): void {
  // Keep opening Steps 0..3 completely uncluttered; spawn wildlife from Step 4 (East sector) onward
  if (state.hqLevel === 1 && state.primitive.tutorialStep < 4) {
    return;
  }

  const stage = state.stage;
  const unlockedSectorCount = state.grid.unlockedSectorIds.length;
  const thawBonus = state.worldEvent.activeId === 'thaw_hunt' ? 3 : 0;
  const targetCount =
    (state.hqLevel >= 2
      ? 6
      : Math.min(8, Math.max(2, 1 + unlockedSectorCount))) + thawBonus;

  // Periodic wildlife spawn on unlocked snow tiles outside central bonfire safe zone
  const speedMult = Math.max(0.25, state.resourceSpeedMult || 1.0);
  const thawSpawnMult = state.worldEvent.activeId === 'thaw_hunt' ? 2.5 : 1.0;
  state.wildlifeSpawnTimer -= dt * speedMult * thawSpawnMult;
  if (state.wildlifeSpawnTimer <= 0 && state.wildlife.length < targetCount) {
    state.wildlifeSpawnTimer = state.wildlife.length < 2 ? 1.8 : 7.5;
    const { hqTileX, hqTileY } = state.grid.origin;
    const validTiles: Array<{ tx: number; ty: number }> = [];
    for (const sector of state.grid.sectors) {
      if (!state.grid.unlockedSectorIds.includes(sector.id)) continue;
      const { tx: rx, ty: ry, w: rw, h: rh } = sector.rect;
      for (let ty = ry; ty < ry + rh; ty++) {
        for (let tx = rx; tx < rx + rw; tx++) {
          const distTiles = Math.hypot(tx - hqTileX, ty - hqTileY);
          if (distTiles < 2.8) continue;
          const pos = tileToWorldCenter(state.grid.origin, tx, ty);
          if (Math.hypot(pos.x - state.player.x, pos.y - state.player.y) < 160) continue;
          validTiles.push({ tx, ty });
        }
      }
    }

    if (validTiles.length > 0) {
      const pick = validTiles[Math.floor(Math.random() * validTiles.length)];
      const distTiles = Math.hypot(pick.tx - hqTileX, pick.ty - hqTileY);
      const pos = tileToWorldCenter(state.grid.origin, pick.tx, pick.ty);
      const sp = pickSpeciesForTile(state, distTiles);
      spawnWildAnimal(
        state,
        sp,
        clamp(pos.x + (Math.random() - 0.5) * 28, 120, stage.worldWidth - 120),
        clamp(pos.y + (Math.random() - 0.5) * 28, 120, stage.worldHeight - 120)
      );
    }
  }

  // Update each live wild animal
  for (let i = state.wildlife.length - 1; i >= 0; i--) {
    const a = state.wildlife[i];
    const def = WILDLIFE_DEFS[a.species];
    if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - dt * 5);
    if (a.attackCooldown > 0) a.attackCooldown -= dt;
    if (a.provokedTimer > 0) a.provokedTimer = Math.max(0, a.provokedTimer - dt);

    if (Math.hypot(a.knockbackX, a.knockbackY) > 4) {
      a.x = clamp(a.x + a.knockbackX * dt, 100, stage.worldWidth - 100);
      a.y = clamp(a.y + a.knockbackY * dt, 100, stage.worldHeight - 100);
      a.knockbackX *= Math.pow(0.05, dt);
      a.knockbackY *= Math.pow(0.05, dt);
      a.facingVisual += (a.facing - a.facingVisual) * Math.min(1, dt * 14);
      continue;
    }

    const dxP = state.player.x - a.x;
    const dyP = state.player.y - a.y;
    const distP = Math.hypot(dxP, dyP);
    const distHq = Math.hypot(a.x - stage.hqX, a.y - stage.hqY);
    const revealed = isWorldPosRevealed(state, a.x, a.y);

    let desiredVx = 0;
    let desiredVy = 0;

    if (revealed && def.behavior === 'timid' && distP < 120) {
      // Timid snow rabbit hops away from player (staying loosely near its home sector)
      const awayX = distP > 1 ? -dxP / distP : 1;
      const awayY = distP > 1 ? -dyP / distP : 0;
      desiredVx = awayX * def.fleeSpeed;
      desiredVy = awayY * def.fleeSpeed;
    } else if (
      revealed &&
      ((def.behavior === 'predator' && distP < 135) ||
        (def.behavior === 'defensive' && a.provokedTimer > 0 && distP < 185))
    ) {
      // Aggressive or provoked beast fights back!
      if (distP <= def.attackRange) {
        if (a.attackCooldown <= 0 && def.attackDamage > 0) {
          a.attackCooldown = def.attackCooldown;
          const dmg = applyDamageToPlayer(state, def.attackDamage);
          if (dmg > 0) {
            cb?.onSfx?.('bonk');
            state.screenShake = Math.max(state.screenShake, 3);
            spawnFloatingText(state, state.player.x, state.player.y - 46, `-${dmg} HP`, '#f87171', 0.96);
          }
        }
      } else if (distP > 1) {
        desiredVx = (dxP / distP) * def.fleeSpeed;
        desiredVy = (dyP / distP) * def.fleeSpeed;
      }
    } else {
      // Calm natural wandering & grazing around home territory
      a.wanderTimer -= dt;
      if (a.wanderTimer <= 0) {
        a.wanderTimer = 2.2 + Math.random() * 2.8;
        const ang = Math.random() * Math.PI * 2;
        const rad = 24 + Math.random() * 88;
        a.wanderTargetX = clamp(a.homeX + Math.cos(ang) * rad, 110, stage.worldWidth - 110);
        a.wanderTargetY = clamp(a.homeY + Math.sin(ang) * rad, 110, stage.worldHeight - 110);
      }
      const dxW = a.wanderTargetX - a.x;
      const dyW = a.wanderTargetY - a.y;
      const dW = Math.hypot(dxW, dyW);
      if (dW > 12) {
        desiredVx = (dxW / dW) * def.speed;
        desiredVy = (dyW / dW) * def.speed;
      }
    }

    // Keep wild animals politely outside the roaring bonfire inner ring
    if (distHq < 145 && distHq > 1) {
      desiredVx += ((a.x - stage.hqX) / distHq) * 70;
      desiredVy += ((a.y - stage.hqY) / distHq) * 70;
    }

    const steerLerp = Math.min(1, dt * 7.5);
    a.vx += (desiredVx - a.vx) * steerLerp;
    a.vy += (desiredVy - a.vy) * steerLerp;
    a.x = clamp(a.x + a.vx * dt, 100, stage.worldWidth - 100);
    a.y = clamp(a.y + a.vy * dt, 100, stage.worldHeight - 100);

    const speedMag = Math.hypot(a.vx, a.vy);
    if (speedMag > 8) {
      a.moveAngle = Math.atan2(a.vy, a.vx);
      if (Math.abs(a.vx) > 10) a.facing = a.vx >= 0 ? 1 : -1;
      a.walkPhase += dt * (8 + speedMag * 0.03);
    } else {
      a.walkPhase += dt * 1.8;
    }
    a.facingVisual += (a.facing - a.facingVisual) * Math.min(1, dt * 14);
  }
}

export function damageWildAnimal(
  state: GameState,
  animal: WildAnimal,
  damage: number,
  sourceX: number,
  sourceY: number,
  cb?: SimCallbacks
): boolean {
  const def = WILDLIFE_DEFS[animal.species];
  animal.hp -= damage;
  animal.hitFlash = 1;
  animal.provokedTimer = 6.0;
  const ang = Math.atan2(animal.y - sourceY, animal.x - sourceX);
  const kb = animal.species === 'mammoth' ? 115 : 210;
  animal.knockbackX = Math.cos(ang) * kb;
  animal.knockbackY = Math.sin(ang) * kb;

  spawnParticles(state, animal.x, animal.y - 12, '#fde68a', 5, 'star', 110);
  spawnFloatingText(state, animal.x, animal.y - 32, `-${damage}`, '#fde047', 0.96);

  if (animal.hp > 0) {
    return false;
  }

  const idx = state.wildlife.indexOf(animal);
  if (idx >= 0) state.wildlife.splice(idx, 1);

  const doc = computeDoctrineModifiers(state.empire);
  if (registerFeverAction(state.fever, animal.species === 'mammoth' ? 16 : 7, doc.feverGainMult)) {
    cb?.onSfx?.('bossTime');
  }
  const parts: string[] = [];
  let offset = -10;
  const huntMult = state.worldEvent.activeId === 'thaw_hunt' ? 1.6 : 1.0;
  for (const [k, rawAmt] of Object.entries(def.drops)) {
    if (typeof rawAmt !== 'number' || rawAmt <= 0) continue;
    const amt = Math.max(1, Math.round(rawAmt * huntMult));
    const itemId = k as CarryItemId;
    state.pickups.push({
      id: state.nextEntityId++,
      type: itemId,
      x: animal.x + offset,
      y: animal.y,
      vx: (Math.random() - 0.5) * 90,
      vy: (Math.random() - 0.5) * 90,
      amount: amt,
      life: 28,
    });
    offset += 20;
    parts.push(`${getItemDef(itemId).icon}+${amt}`);
  }

  spawnCelebrationConfetti(state, animal.x, animal.y, animal.species === 'mammoth' ? 20 : 10);
  spawnFloatingText(
    state,
    animal.x,
    animal.y - 44,
    `🏹 ${def.name} 狩猟！ ${parts.join(' ')}`,
    '#86efac',
    animal.species === 'mammoth' ? 1.2 : 1.05
  );
  return true;
}
