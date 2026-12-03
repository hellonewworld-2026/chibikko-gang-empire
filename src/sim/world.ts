import {
  ALLIES,
  ENEMIES,
  getEnemyDisplayName,
  MOB_ARCHETYPES,
  MOBS,
  type EnemyArchetype,
} from '../data/characters';
import { getFacilityEvolvedShortName, getFacilityTierStats } from '../data/facilityUpgrades';
import { getItemDef, ITEM_IDS, type CarryItemId, type ItemCostMap, type ItemId } from '../data/items';
import { getStage1FacilityDef, getStage1HqDef } from '../data/stages/stage1_snowlot';
import type { FacilityDef } from '../data/stages/types';
import { formatToolLockedMessage } from '../data/tools';
import {
  getBaseBodyguardDamage,
  getBaseHarvestCooldown,
  getBasePlayerAttackCooldown,
} from '../data/upgrades';
import { computeEffectiveTowerStats } from '../data/towers';
import { updateDayNight } from './dayNight';
import {
  spawnCelebrationConfetti,
  spawnFloatingText,
  spawnFlyingItem,
  spawnParticles,
} from './effects';
import { addEmpireScore, computeDoctrineModifiers } from './empire';
import { onEraBossDefeated, onPlayerFaintDuringEraBoss, retryRetreatedEraBoss, triggerEraBossOrAdvance, updateEraBoss } from './eraBoss';
import { getFacilityWorldPos } from './facilityPos';
import { FEVER_DURATION, getFeverMultipliers, registerFeverAction, updateFever } from './fever';
import {
  getEffectiveSectorCost,
  getSectorPadWorldPos,
} from './grid';
import { findNearestObstacle, hitObstacle, resolveObstacleCollision } from './obstacles';
import {
  CHAPTER_TITLES,
  evaluatePrimitiveChapter,
  evaluateTutorialStep,
  FUEL_PER_WOOD,
  getBonfireFuelBurnPerSec,
  getBonfireUpgradeCost,
  getPopulationCap,
  getRescuedPopulation,
  isSurvivorVisible,
  isWorldPosRevealed,
  THAW_DURATION_SEC,
} from './primitive';
import {
  addDirectToInventory,
  consumeItem,
  getTotalItemCount,
  stashAllCarried,
} from './stack';
import {
  createRaiderEntity,
  getAllyCombatMultiplier,
  getCrewRoleBonuses,
  getFacilityRepairCost,
  getFeverGainMultiplier,
  getFortressAutoSpeedMult,
  getHarvestPower,
  getHarvestYieldMultiplier,
  getHenchmanSpeed,
  getIncomeMultiplier,
  getObstacleClearPower,
  getPlayerAttackDamage,
  getPlayerSpeed,
  getPlayerToolTier,
  getRemainingCost,
  getWarmRadius,
  isCostSatisfied,
  isFacilityOperated,
  isFacilityUnlockedNow,
  isHqUpgradeReadyToShow,
  isSectorVisibleNow,
  spawnEnemiesForCamp,
  spawnHenchmanForFacility,
  spawnRescuedSurvivorWorker,
} from './state';
import { applyDamageToPlayer, updatePlayerSurvival } from './survival';
import { computeTechBonuses } from './tech';
import type {
  GameState,
  Raider,
  ResourceNodeState,
  SimCallbacks,
  SimMoveInput,
  WildAnimal,
} from './types';
import { damageWildAnimal, updateWildlife } from './wildlife';
import { updateWorldEvents } from './worldEvents';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function triggerFeverGain(state: GameState, pts: number, cb?: SimCallbacks): void {
  // Era 6 Signature Ability: Neo-Overdrive extends Boss Time duration by +50%!
  state.fever.maxDuration = state.hqLevel >= 6 ? FEVER_DURATION * 1.5 : FEVER_DURATION;
  const started = registerFeverAction(state.fever, pts, getFeverGainMultiplier(state));
  if (started) {
    cb?.onSfx?.('bossTime');
    state.screenShake = Math.max(state.screenShake, 8);
    spawnCelebrationConfetti(state, state.player.x, state.player.y - 20, 32);
    spawnFloatingText(
      state,
      state.player.x,
      state.player.y - 72,
      state.hqLevel >= 6
        ? '👑 ネオ・オーバードライブ発動！2.5倍パワー＆持続1.5倍！'
        : '🔥 ボスタイム発動！無敵のスピード＆2倍パワー！',
      '#fde047',
      1.35
    );
  }
}

export function updateSimulation(
  state: GameState,
  move: SimMoveInput,
  dt: number,
  cb?: SimCallbacks
): void {
  const clampedDt = Math.min(dt, 0.05);
  state.time += clampedDt;
  state.dayNight = updateDayNight(state.dayNight, clampedDt);
  updateFever(state.fever, clampedDt);

  if (state.screenShake > 0) state.screenShake = Math.max(0, state.screenShake - clampedDt * 24);
  if (state.payComboDecay > 0) {
    state.payComboDecay -= clampedDt;
    if (state.payComboDecay <= 0) state.payComboPitch = 0;
  }
  if (state.hqPopAnim > 0) state.hqPopAnim = Math.max(0, state.hqPopAnim - clampedDt * 2.2);
  if (state.raidBannerTimer > 0) state.raidBannerTimer = Math.max(0, state.raidBannerTimer - clampedDt);

  updateWeather(state, clampedDt);
  updateWorldEvents(state, clampedDt, cb);
  updatePrimitiveEra(state, clampedDt, cb);
  updatePlayer(state, move, clampedDt, cb);
  updateResourceNodesAndObstacles(state, clampedDt);
  updateFacilities(state, clampedDt, cb);
  updateCustomers(state, clampedDt, cb);
  const henchPrev = snapshotPositions(state.henchmen);
  updateHenchmen(state, clampedDt, cb);
  applyMoveAngles(state.henchmen, henchPrev, clampedDt);
  const raiderPrev = snapshotPositions(state.raiders);
  updateEraBoss(state, clampedDt, cb);
  updateRivalCampsAndRaids(state, clampedDt, cb);
  applyMoveAngles(
    state.raiders.filter((r) => Math.hypot(r.knockbackX, r.knockbackY) <= 4),
    raiderPrev,
    clampedDt
  );
  updateWildlife(state, clampedDt, cb);
  updateProjectiles(state, clampedDt, cb);
  updatePickups(state, clampedDt, cb);
  updateFlyingItems(state, clampedDt);
  updateParticlesAndTexts(state, clampedDt);

  const camLerp = 1 - Math.exp(-7.5 * clampedDt);
  state.camX += (state.player.x - state.camX) * camLerp;
  state.camY += (state.player.y - state.camY) * camLerp;
}

interface Movable {
  x: number;
  y: number;
  moveAngle: number;
}

export function snapshotPositions<T extends Movable>(list: readonly T[]): Map<T, { x: number; y: number }> {
  const m = new Map<T, { x: number; y: number }>();
  for (const e of list) m.set(e, { x: e.x, y: e.y });
  return m;
}

/** Derive a smoothed heading from real displacement so 8-direction 3D sheets pick the right row. */
export function applyMoveAngles<T extends Movable>(
  list: readonly T[],
  prev: Map<T, { x: number; y: number }>,
  dt: number
): void {
  if (dt <= 0) return;
  const k = Math.min(1, dt * 12);
  for (const e of list) {
    const p = prev.get(e);
    if (!p) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    if (dx * dx + dy * dy < (6 * dt) * (6 * dt)) continue;
    const target = Math.atan2(dy, dx);
    let diff = target - e.moveAngle;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    e.moveAngle += diff * k;
  }
}

function updatePrimitiveEra(state: GameState, dt: number, cb?: SimCallbacks): void {
  if (state.hqLevel > 1) return;
  const prim = state.primitive;
  const p = state.player;

  // 1. Drain bonfire fuel over time (stronger in blizzard, mitigated by fire_craft)
  const hasFireCraft = state.unlockedTechIds.includes('fire_craft');
  const isBlizzard = state.blizzardActiveTimer > 0 || prim.chapter === 0;
  const prevIntensityLow = prim.bonfireFuel < 20;
  const burn = getBonfireFuelBurnPerSec(prim, isBlizzard, hasFireCraft);
  // In Chapter 0 keep minimum ember (5%) so brand-new players don't softlock in the first 30s
  const minFloor = prim.chapter === 0 ? 6 : 0;
  prim.bonfireFuel = Math.max(minFloor, prim.bonfireFuel - burn * dt);
  if ((prim.bonfireFuel < 20) !== prevIntensityLow) {
    state.groundCacheDirty = true;
  }

  // 2. Auto-stoke bonfire with wood when player approaches central fire
  const distFire = Math.hypot(p.x - state.stage.hqX, p.y - state.stage.hqY);
  if (distFire < 105 && prim.bonfireFuel < 86 && p.payCooldown <= 0) {
    const haveWood = getTotalItemCount(state.inventory, p.carriedStack, 'wood');
    if (haveWood >= 1 && consumeItem(p.carriedStack, state.inventory, 'wood', 1)) {
      p.payCooldown = 0.28;
      prim.bonfireFuel = Math.min(100, prim.bonfireFuel + FUEL_PER_WOOD);
      prim.openingWoodStoked += 1;
      state.groundCacheDirty = true;
      cb?.onSfx?.('chop');
      spawnFlyingItem(state, 'wood', p.x, p.y - 26, state.stage.hqX, state.stage.hqY - 10, 0.24);
      spawnParticles(state, state.stage.hqX, state.stage.hqY - 12, '#fb923c', 7, 'circle', 85);
      spawnFloatingText(state, state.stage.hqX, state.stage.hqY - 48, '🔥 薪をくべた！', '#fdba74', 1.05);
    }
  }

  // 3. Thaw nearby visible frozen survivors (gated by housing cap!)
  const pop = getRescuedPopulation(prim);
  const popCap = getPopulationCap(state);
  for (const surv of prim.survivors) {
    if (!isSurvivorVisible(state, surv)) continue;
    const d = Math.hypot(p.x - surv.x, p.y - surv.y);
    if (d < 74) {
      if (pop >= popCap) {
        if (p.lockedNoticeCooldown <= 0) {
          p.lockedNoticeCooldown = 2.0;
          spawnFloatingText(state, surv.x, surv.y - 44, '⛺ テントが足りない！人口上限を上げよう', '#fca5a5', 1.05);
        }
        continue;
      }
      surv.thawProgress = Math.min(1, surv.thawProgress + dt / THAW_DURATION_SEC);
      if (Math.random() < dt * 10) {
        spawnParticles(state, surv.x, surv.y - 12, '#bae6fd', 2, 'circle', 55);
      }
      if (surv.thawProgress >= 1) {
        surv.rescued = true;
        spawnRescuedSurvivorWorker(state, surv);
        cb?.onSfx?.('buildComplete');
        spawnCelebrationConfetti(state, surv.x, surv.y - 10, 22);
        spawnFloatingText(state, surv.x, surv.y - 44, `🎉 ${surv.name} が仲間になった！`, '#fde047', 1.2);
        cb?.onSave?.(state);
      }
    } else if (surv.thawProgress > 0) {
      surv.thawProgress = Math.max(0, surv.thawProgress - dt * 0.25);
    }
  }

  // 4. Advance guided tutorial steps (0 -> 7)
  const nextStep = evaluateTutorialStep(state);
  if (nextStep > prim.tutorialStep) {
    prim.tutorialStep = nextStep;
    state.groundCacheDirty = true;
    cb?.onSfx?.('buildComplete');
    if (nextStep === 7) {
      spawnFloatingText(state, state.stage.hqX, state.stage.hqY - 78, '🔥 チュートリアル完了！部族を拡大せよ！', '#fde047', 1.25);
    }
    cb?.onSave?.(state);
  }

  // 5. Advance Era 1 chapters monotonically (0 -> 4)
  const nextChapter = evaluatePrimitiveChapter(state);
  if (nextChapter > prim.chapter) {
    prim.chapter = nextChapter;
    if (nextChapter >= 2) {
      state.grid.freePlacementUnlocked = true;
    }
    state.groundCacheDirty = true;
    cb?.onSfx?.('rankUp');
    state.screenShake = Math.max(state.screenShake, 7);
    spawnCelebrationConfetti(state, state.stage.hqX, state.stage.hqY - 24, 40);
    spawnFloatingText(
      state,
      state.stage.hqX,
      state.stage.hqY - 78,
      `📜 ${CHAPTER_TITLES[nextChapter]}`,
      '#fde047',
      1.32
    );
    cb?.onSave?.(state);
  }
}

function updateWeather(state: GameState, dt: number): void {
  if (state.hqLevel >= 2 && state.hqLevel < 6) {
    if (state.blizzardActiveTimer > 0) {
      state.blizzardActiveTimer = Math.max(0, state.blizzardActiveTimer - dt);
    } else if (state.worldEvent.activeId === null) {
      state.blizzardTimer -= dt;
      if (state.blizzardTimer <= 0) {
        state.blizzardActiveTimer = 15;
        state.blizzardTimer = 74;
        spawnFloatingText(
          state,
          state.player.x,
          state.player.y - 68,
          '❄️ 寒波到来！シマの外は急激に冷えるぞ！',
          '#bae6fd',
          1.15
        );
      }
    }
  } else {
    state.blizzardActiveTimer = 0;
  }

  const windBoost = state.blizzardActiveTimer > 0 ? 3.2 : 1;
  const w = state.stage.worldWidth;
  const h = state.stage.worldHeight;
  for (const s of state.snowflakes) {
    s.y += s.speedY * windBoost * dt;
    s.x += (s.driftX * windBoost + Math.sin(state.time * 1.4 + s.phase) * 18) * dt;
    if (s.y > h) {
      s.y = -10;
      s.x = Math.random() * w;
    }
    if (s.x < 0) s.x += w;
    if (s.x > w) s.x -= w;
  }

  // Periodic Golden Bonus Crate
  const gb = state.stage.goldenBonus;
  state.goldenCrateTimer -= dt;
  if (state.goldenCrateTimer <= 0) {
    state.goldenCrateTimer = gb.intervalSec;
    const hasGolden = state.nodes.some((n) => n.kind === 'golden_bonus' && n.respawnTimer <= 0);
    if (!hasGolden) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.min(gb.maxRadius, getWarmRadius(state) + gb.warmRadiusOffset);
      const gx = clamp(state.stage.hqX + Math.cos(ang) * rad, gb.edgeMargin, w - gb.edgeMargin);
      const gy = clamp(state.stage.hqY + Math.sin(ang) * rad, gb.edgeMargin, h - gb.edgeMargin);
      state.nodes.push({
        id: `golden_${state.nextEntityId++}`,
        x: gx,
        y: gy,
        kind: 'golden_bonus',
        zone: 1,
        hp: gb.hp,
        maxHp: gb.hp,
        respawnTimer: 0,
        maxRespawn: 9999,
        hitShake: 0,
        requiredTier: 1,
        lockedWarnTimer: 0,
      });
      spawnFloatingText(state, gx, gy - 45, '✨ 黄金の宝箱が出現！', '#fde047', 1.15);
      spawnCelebrationConfetti(state, gx, gy, 12);
    }
  }
}

function payTowardsPad(
  state: GameState,
  cost: Readonly<ItemCostMap>,
  paid: Partial<Record<ItemId, number>>,
  targetX: number,
  targetY: number,
  cb?: SimCallbacks
): boolean {
  const rem = getRemainingCost(cost, paid);
  for (const itemId of ITEM_IDS) {
    const need = rem[itemId] ?? 0;
    if (need <= 0) continue;
    const have = getTotalItemCount(state.inventory, state.player.carriedStack, itemId);
    if (have <= 0) continue;

    // Smooth ~16-tick pay speed regardless of Era 1 (wood: 8) or Era 6 (cash: 250000)
    const batch = Math.min(need, have, Math.max(1, Math.ceil((cost[itemId] ?? 16) / 16)));

    const consumed = consumeItem(state.player.carriedStack, state.inventory, itemId, batch);
    if (consumed > 0) {
      paid[itemId] = (paid[itemId] ?? 0) + consumed;
      spawnFlyingItem(state, itemId, state.player.x, state.player.y - 28, targetX, targetY - 8, 0.22);
      state.player.payCooldown = 0.072;
      cb?.onSfx?.('payStep', state.payComboPitch);
      state.payComboPitch = Math.min(9, state.payComboPitch + 1);
      state.payComboDecay = 0.6;
      triggerFeverGain(state, 2.2, cb);
      return true;
    }
  }
  return false;
}

function updatePlayer(
  state: GameState,
  move: SimMoveInput,
  dt: number,
  cb?: SimCallbacks
): void {
  const p = state.player;
  const stage = state.stage;

  // Survival tick (cold exposure, warmth, frostbite HP, campfire recovery, faint return)
  if (state.frostWarnCooldown > 0) state.frostWarnCooldown = Math.max(0, state.frostWarnCooldown - dt);
  const surv = updatePlayerSurvival(state, dt);
  if (surv.frostbiting && !surv.fainted && state.frostWarnCooldown <= 0) {
    state.frostWarnCooldown = 2.6;
    spawnFloatingText(state, p.x, p.y - 54, '🥶 凍傷ダメージ！焚き火へ戻れ！', '#7dd3fc', 1.05);
  }
  if (surv.fainted) {
    cb?.onSfx?.('faint');
    if (state.eraBoss.phase === 'active') {
      onPlayerFaintDuringEraBoss(state, cb);
    } else {
      const lossParts: string[] = [];
      if (surv.droppedCount > 0) lossParts.push(`資材-${surv.droppedCount}`);
      if (surv.droppedCash > 0) lossParts.push(`${state.hqLevel <= 3 ? '🪙' : '💵'}-${surv.droppedCash}`);
      const lossSuffix = lossParts.length > 0 ? `（${lossParts.join(' / ')}）` : '';
      const msg =
        surv.faintCause === 'cold'
          ? `🥶 寒さで力尽き本部へ緊急搬送…${lossSuffix}`
          : `💫 敵にやられて本部へ撤退…${lossSuffix}`;
      spawnFloatingText(state, stage.playerSpawnX, stage.playerSpawnY - 62, msg, '#fca5a5', 1.18);
      cb?.onSave?.(state);
    }
  }

  const coldSlowdown = 1 - p.coldFactor * 0.22;
  const maxSpeed = getPlayerSpeed(state) * coldSlowdown;

  p.vx = move.x * maxSpeed;
  p.vy = move.y * maxSpeed;
  const margin = stage.playerBoundsMargin;
  p.x = clamp(p.x + p.vx * dt, margin, stage.worldWidth - margin);
  p.y = clamp(p.y + p.vy * dt, margin, stage.worldHeight - margin);

  // Push out of HQ central collider
  const dxHq = p.x - stage.hqX;
  const dyHq = p.y - stage.hqY;
  const dHq = Math.hypot(dxHq, dyHq);
  if (dHq < stage.hqColliderRadius && dHq > 0.01) {
    p.x = stage.hqX + (dxHq / dHq) * stage.hqColliderRadius;
    p.y = stage.hqY + (dyHq / dHq) * stage.hqColliderRadius;
  }

  // Push out of uncleared obstacles
  resolveObstacleCollision(state, 18);

  const speedMag = Math.hypot(p.vx, p.vy);
  if (speedMag > 10) {
    p.walkPhase += dt * (9.5 + speedMag * 0.022);
    p.moveAngle = Math.atan2(p.vy, p.vx);
    if (Math.abs(p.vx) > 6) p.facing = p.vx > 0 ? 1 : -1;
    p.stepDustTimer -= dt;
    if (p.stepDustTimer <= 0) {
      p.stepDustTimer = 0.17;
      const dustCol = surv.inSnow ? '#f1f5f9' : '#d6c3a5';
      spawnParticles(state, p.x - p.facing * 5, p.y + 2, dustCol, 1, 'smoke', 24);
    }
    if (state.fever.activeTimer > 0 && Math.random() < 0.38) {
      spawnParticles(state, p.x, p.y - 4, '#f59e0b', 1, 'star', 50);
    }
  } else {
    p.walkPhase += dt * 2.2;
  }
  p.facingVisual += (p.facing - p.facingVisual) * Math.min(1, dt * 16);

  p.stackSwayX += (-p.vx * 0.032 - p.stackSwayX) * Math.min(1, dt * 10);
  p.stackSwayY += (-p.vy * 0.02 - p.stackSwayY) * Math.min(1, dt * 10);

  if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 5.2);
  if (p.harvestCooldown > 0) p.harvestCooldown -= dt;
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (p.payCooldown > 0) p.payCooldown -= dt;
  if (p.lockedNoticeCooldown > 0) p.lockedNoticeCooldown -= dt;

  // NOTE: Player has UNLIMITED direct-to-inventory carry — zero bonfire drop-off trips needed!

  // 0. Era 5+ Signature Ability: Autonomous Cyber Companion Drone
  const playerTier = getPlayerToolTier(state);
  if (state.hqLevel >= 5) {
    state.droneCooldown -= dt;
    if (state.droneCooldown <= 0) {
      let droneRaider: Raider | null = null;
      let bestDroneRaiderD = 260;
      for (const r of state.raiders) {
        const d = Math.hypot(r.x - p.x, r.y - p.y);
        if (d < bestDroneRaiderD) {
          bestDroneRaiderD = d;
          droneRaider = r;
        }
      }
      if (droneRaider) {
        state.droneCooldown = 0.85;
        const dmg = Math.max(8, Math.round(getPlayerAttackDamage(state) * 0.5));
        damageRaider(state, droneRaider, dmg, p.x, p.y - 32, cb);
        spawnParticles(state, droneRaider.x, droneRaider.y - 14, '#38bdf8', 5, 'star', 110);
      } else {
        let droneNode: ResourceNodeState | null = null;
        let bestDroneNodeD = 260;
        for (const n of state.nodes) {
          if (n.respawnTimer > 0 || n.requiredTier > playerTier) continue;
          if (!isWorldPosRevealed(state, n.x, n.y)) continue;
          const d = Math.hypot(n.x - p.x, n.y - p.y);
          if (d < bestDroneNodeD) {
            bestDroneNodeD = d;
            droneNode = n;
          }
        }
        if (droneNode) {
          state.droneCooldown = 0.85;
          hitResourceNode(state, droneNode, getHarvestPower(state) * 0.5, true, cb);
          spawnParticles(state, droneNode.x, droneNode.y - 10, '#38bdf8', 4, 'star', 95);
        }
      }
    }
  }

  // 1. Auto-attack nearby raiders OR wild animals (hunting for meat & fur!)
  if (p.attackCooldown <= 0) {
    let closestRaider: Raider | null = null;
    let bestD = 78;
    for (const r of state.raiders) {
      const d = Math.hypot(r.x - p.x, r.y - p.y);
      if (d < bestD) {
        bestD = d;
        closestRaider = r;
      }
    }
    if (closestRaider) {
      const fever = getFeverMultipliers(state.fever);
      p.attackCooldown = getBasePlayerAttackCooldown(state.upgrades.power) / (fever.active ? 1.25 : 1);
      p.swingAnim = 1;
      p.facing = closestRaider.x >= p.x ? 1 : -1;
      const baseDmg = getPlayerAttackDamage(state);
      damageRaider(state, closestRaider, baseDmg, p.x, p.y, cb);
      // Era 3+ Signature Ability: Cleave Swing hits 1 additional nearby raider for 55% damage
      if (state.hqLevel >= 3) {
        let cleaveTarget: Raider | null = null;
        let bestCleaveD = 95;
        for (const r of state.raiders) {
          if (r === closestRaider) continue;
          const d = Math.hypot(r.x - p.x, r.y - p.y);
          if (d < bestCleaveD) {
            bestCleaveD = d;
            cleaveTarget = r;
          }
        }
        if (cleaveTarget) {
          damageRaider(state, cleaveTarget, Math.max(4, Math.round(baseDmg * 0.55)), p.x, p.y, cb);
        }
      }
      cb?.onSfx?.('bonk');
      state.screenShake = Math.max(state.screenShake, 3.5);
    } else if (state.wildlife.length > 0) {
      let closestAnimal: WildAnimal | null = null;
      let bestAnimalD = 82;
      for (const a of state.wildlife) {
        if (!isWorldPosRevealed(state, a.x, a.y)) continue;
        const d = Math.hypot(a.x - p.x, a.y - p.y);
        if (d < bestAnimalD) {
          bestAnimalD = d;
          closestAnimal = a;
        }
      }
      if (closestAnimal) {
        const fever = getFeverMultipliers(state.fever);
        p.attackCooldown = getBasePlayerAttackCooldown(state.upgrades.power) / (fever.active ? 1.25 : 1);
        p.swingAnim = 1;
        p.facing = closestAnimal.x >= p.x ? 1 : -1;
        damageWildAnimal(state, closestAnimal, getPlayerAttackDamage(state), p.x, p.y, cb);
        cb?.onSfx?.('bonk');
        state.screenShake = Math.max(state.screenShake, 2.8);
      }
    }
  }

  // 2. Auto-clear nearby Obstacle (snow pile / rubble / ice wall) OR Auto-harvest nearby Resource Node
  if (p.harvestCooldown <= 0) {
    const nearObs = findNearestObstacle(state, p.x, p.y, 44);
    if (nearObs) {
      p.harvestCooldown = getBaseHarvestCooldown(state.upgrades.power);
      p.swingAnim = 1;
      p.facing = nearObs.x >= p.x ? 1 : -1;
      const res = hitObstacle(state, nearObs, getObstacleClearPower(state), playerTier, Number.POSITIVE_INFINITY);
      if (res.blocked) {
        if (p.lockedNoticeCooldown <= 0) {
          p.lockedNoticeCooldown = 1.6;
          cb?.onSfx?.('toolBlocked');
          spawnFloatingText(state, nearObs.x, nearObs.y - 44, formatToolLockedMessage(res.requiredTier), '#fca5a5', 1.02);
        }
      } else {
        const prof = stage.obstacleProfiles[nearObs.kind];
        cb?.onSfx?.(nearObs.kind === 'snow_pile' ? 'digSnow' : 'breakRubble');
        spawnParticles(state, nearObs.x, nearObs.y, prof.color, 7, 'rect', 125);
        triggerFeverGain(state, res.clearedNow ? 14 : 4, cb);
        if (res.clearedNow) {
          state.screenShake = Math.max(state.screenShake, 6);
          spawnCelebrationConfetti(state, nearObs.x, nearObs.y, 20);
          const rewardStr = Object.entries(res.rewards)
            .map(([k, v]) => `${getItemDef(k as ItemId).icon}+${v}`)
            .join(' ');
          spawnFloatingText(
            state,
            nearObs.x,
            nearObs.y - 48,
            `⛏️ ${prof.name} 開拓！ ${rewardStr} ${state.hqLevel <= 3 ? '🪙' : '💵'}+${res.cashReward}`,
            '#fef08a',
            1.18
          );
          cb?.onSave?.(state);
        }
      }
    } else {
      // Find nearest resource node (unlimited carry — never blocked by a full backpack!)
      let nearest: ResourceNodeState | null = null;
      let bestD = 76;
      for (const n of state.nodes) {
        if (n.respawnTimer > 0) continue;
        if (!isWorldPosRevealed(state, n.x, n.y)) continue;
        const d = Math.hypot(n.x - p.x, n.y - p.y);
        if (d < bestD) {
          bestD = d;
          nearest = n;
        }
      }
      if (nearest) {
        if (playerTier < nearest.requiredTier) {
          if (p.lockedNoticeCooldown <= 0) {
            p.lockedNoticeCooldown = 1.6;
            nearest.hitShake = 0.6;
            nearest.lockedWarnTimer = 2.0;
            cb?.onSfx?.('toolBlocked');
            spawnFloatingText(
              state,
              nearest.x,
              nearest.y - 38,
              formatToolLockedMessage(nearest.requiredTier),
              '#fca5a5',
              1.02
            );
          }
        } else {
          p.harvestCooldown = getBaseHarvestCooldown(state.upgrades.power);
          p.swingAnim = 1;
          p.facing = nearest.x >= p.x ? 1 : -1;
          const harvestDmg = getHarvestPower(state);
          hitResourceNode(state, nearest, harvestDmg, true, cb);
          // Era 3+ Signature Ability: Cleave Swing also harvests 1 additional nearby revealed node!
          if (state.hqLevel >= 3) {
            let cleaveNode: ResourceNodeState | null = null;
            let bestCleaveD = 95;
            for (const n of state.nodes) {
              if (n === nearest || n.respawnTimer > 0 || n.requiredTier > playerTier) continue;
              if (!isWorldPosRevealed(state, n.x, n.y)) continue;
              const d = Math.hypot(n.x - p.x, n.y - p.y);
              if (d < bestCleaveD) {
                bestCleaveD = d;
                cleaveNode = n;
              }
            }
            if (cleaveNode) {
              hitResourceNode(state, cleaveNode, harvestDmg * 0.55, true, cb);
            }
          }
        }
      }
    }
  }

  // 3. Auto-collect pending cash & ALL resources from built facilities (unlimited carry!)
  for (const def of stage.facilities) {
    const fs = state.facilities[def.id];
    if (!fs.built) continue;
    const distPile = Math.hypot(p.x - fs.cashPileX, p.y - fs.cashPileY);
    if (distPile < 66) {
      if (fs.pendingCash >= 1) {
        const amt = Math.floor(fs.pendingCash);
        fs.pendingCash -= amt;
        state.inventory.cash += amt;
        state.totalCashEarned += amt;
        cb?.onSfx?.('cash');
        triggerFeverGain(state, 5.5, cb);
        const flies = Math.min(5, Math.max(1, Math.ceil(amt / 8)));
        for (let i = 0; i < flies; i++) {
          spawnFlyingItem(
            state,
            'cash',
            fs.cashPileX + (Math.random() - 0.5) * 20,
            fs.cashPileY + (Math.random() - 0.5) * 14,
            p.x,
            p.y - 28,
            0.24 + i * 0.04
          );
        }
        spawnFloatingText(state, fs.cashPileX, fs.cashPileY - 22, `+${state.hqLevel <= 3 ? '🪙' : '💵'}${amt}`, '#4ade80', 1.1);
      }
      for (const [field, itemId, col] of [
        ['pendingWood', 'wood', '#fde68a'],
        ['pendingStone', 'stone', '#d6d3d1'],
        ['pendingMeat', 'meat', '#fca5a5'],
        ['pendingFur', 'fur', '#fef3c7'],
        ['pendingScrap', 'scrap', '#cbd5e1'],
        ['pendingIce', 'ice', '#7dd3fc'],
      ] as const) {
        const take = Math.floor(fs[field]);
        if (take >= 1) {
          fs[field] -= take;
          addDirectToInventory(p.carriedStack, state.inventory, itemId, take);
          cb?.onSfx?.('chop');
          spawnFlyingItem(state, itemId, fs.cashPileX, fs.cashPileY, p.x, p.y - 26, 0.25);
          spawnFloatingText(
            state,
            fs.cashPileX,
            fs.cashPileY - 22,
            `+${getItemDef(itemId).icon}${take}`,
            col,
            1
          );
        }
      }
    }
  }

  // 4. Auto-pay Facility Construction Pads (strictly gated by Era, Chapter & Tutorial Step)
  if (p.payCooldown <= 0) {
    for (const def of stage.facilities) {
      const fs = state.facilities[def.id];
      if (fs.built || !isFacilityUnlockedNow(state, def)) continue;
      const pos = getFacilityWorldPos(state, def);
      if (Math.hypot(p.x - pos.padX, p.y - pos.padY) < 58) {
        if (payTowardsPad(state, def.cost, fs.paid, pos.padX, pos.padY, cb)) {
          if (isCostSatisfied(def.cost, fs.paid)) {
            fs.built = true;
            fs.buildPopAnim = 1;
            addEmpireScore(state.empire, def.doctrineAffinity, def.doctrineScorePoints);
            state.groundCacheDirty = true;
            cb?.onSfx?.('buildComplete');
            state.screenShake = Math.max(state.screenShake, 6);
            spawnCelebrationConfetti(state, pos.x, pos.y, 26);
            spawnFloatingText(state, pos.x, pos.y - 54, `🎉 ${def.shortName} 完成！`, '#fef08a', 1.25);
            if (def.kind === 'henchman' || def.kind === 'bodyguard') {
              spawnHenchmanForFacility(state, def.id);
            }
            cb?.onSave?.(state);
          }
        }
        break;
      }
    }
  }

  // 4a-repair. Auto-pay Damaged Facility Repair Pads (Player-only resource spending, 35% cost)
  if (p.payCooldown <= 0) {
    for (const def of stage.facilities) {
      const fs = state.facilities[def.id];
      if (!fs.built || !fs.damaged) continue;
      const pos = getFacilityWorldPos(state, def);
      if (Math.hypot(p.x - pos.padX, p.y - pos.padY) < 62) {
        const repairCost = getFacilityRepairCost(def);
        if (payTowardsPad(state, repairCost, fs.repairPaid, pos.padX, pos.padY, cb)) {
          if (isCostSatisfied(repairCost, fs.repairPaid)) {
            fs.damaged = false;
            fs.hp = fs.maxHp;
            fs.repairPaid = {};
            fs.underAttackTimer = 0;
            fs.buildPopAnim = 1;
            state.groundCacheDirty = true;
            cb?.onSfx?.('buildComplete');
            spawnCelebrationConfetti(state, pos.x, pos.y - 12, 18);
            const facName = getFacilityEvolvedShortName(def, fs.eraTier);
            spawnFloatingText(state, pos.x, pos.y - 46, `🔧 ${facName} を修復完了！`, '#86efac', 1.15);
            cb?.onSave?.(state);
          }
        }
        break;
      }
    }
  }

  // 4b. Auto-pay Adjacent Locked Territory Sectors (Step 4: East sector first, Step 7+: all adjacent)
  if (p.payCooldown <= 0) {
    for (const sector of state.grid.sectors) {
      if (!isSectorVisibleNow(state, sector)) continue;
      const pad = getSectorPadWorldPos(state.grid, sector);
      if (Math.hypot(p.x - pad.x, p.y - pad.y) < 62) {
        const cost = getEffectiveSectorCost(state.grid, sector);
        const paid = (state.grid.sectorPaid[sector.id] ??= {});
        if (payTowardsPad(state, cost, paid, pad.x, pad.y, cb)) {
          if (isCostSatisfied(cost, paid)) {
            state.grid.unlockedSectorIds.push(sector.id);
            delete state.grid.sectorPaid[sector.id];
            if (state.grid.unlockedSectorIds.length >= 3) {
              state.grid.freePlacementUnlocked = true;
            }
            state.groundCacheDirty = true;
            cb?.onSfx?.('buildComplete');
            state.screenShake = Math.max(state.screenShake, 5);
            spawnCelebrationConfetti(state, pad.x, pad.y, 20);
            spawnFloatingText(state, pad.x, pad.y - 36, `❄️ ${sector.name} を開拓！`, '#bae6fd', 1.2);
            cb?.onSave?.(state);
          }
        }
        break;
      }
    }
  }

  // 4c. Era 1 Bonfire Upgrade Pad (Lv 1 -> Lv 5, crystal-clear from Step 6 onward!)
  if (
    p.payCooldown <= 0 &&
    state.hqLevel === 1 &&
    state.primitive.tutorialStep >= 6 &&
    state.primitive.bonfireLevel < 5 &&
    state.primitive.bonfireFuel >= 18
  ) {
    const bonfireCost = getBonfireUpgradeCost(state.primitive.bonfireLevel);
    if (bonfireCost && Math.hypot(p.x - stage.hqPadX, p.y - stage.hqPadY) < stage.hqPadRadius) {
      if (payTowardsPad(state, bonfireCost, state.primitive.bonfirePaid, stage.hqPadX, stage.hqPadY, cb)) {
        if (isCostSatisfied(bonfireCost, state.primitive.bonfirePaid)) {
          state.primitive.bonfireLevel = Math.min(5, state.primitive.bonfireLevel + 1) as typeof state.primitive.bonfireLevel;
          state.primitive.bonfirePaid = {};
          state.primitive.bonfireFuel = 100;
          state.hqPopAnim = 1;
          state.groundCacheDirty = true;
          cb?.onSfx?.('rankUp');
          state.screenShake = Math.max(state.screenShake, 7);
          spawnCelebrationConfetti(state, stage.hqX, stage.hqY - 18, 34);
          spawnFloatingText(
            state,
            stage.hqX,
            stage.hqY - 72,
            `🔥 大焚き火 Lv.${state.primitive.bonfireLevel}！ 暖房マス拡大！`,
            '#fdba74',
            1.3
          );
          cb?.onSave?.(state);
        }
      }
    }
  }

  // 5. Auto-pay HQ Era Upgrade Pad (Era 1..5 -> Era Boss / Next Era; Era 6 -> Era Boss 6 -> Crown Monument Victory!)
  if (p.payCooldown <= 0 && state.eraBoss.phase === 'retreated') {
    if (Math.hypot(p.x - stage.hqPadX, p.y - stage.hqPadY) < stage.hqPadRadius) {
      if (retryRetreatedEraBoss(state, cb)) {
        p.payCooldown = 0.6;
      }
    }
  } else if (p.payCooldown <= 0 && isHqUpgradeReadyToShow(state)) {
    if (Math.hypot(p.x - stage.hqPadX, p.y - stage.hqPadY) < stage.hqPadRadius) {
      const hqDef = getStage1HqDef(state.hqLevel);
      if (payTowardsPad(state, hqDef.upgradeCost, state.hqPaid, stage.hqPadX, stage.hqPadY, cb)) {
        if (isCostSatisfied(hqDef.upgradeCost, state.hqPaid)) {
          triggerEraBossOrAdvance(state, cb);
        }
      }
    }
  }
}

function hitResourceNode(
  state: GameState,
  node: ResourceNodeState,
  damage: number,
  byPlayer: boolean,
  cb?: SimCallbacks,
  crewYieldMult = 1
): Record<CarryItemId, number> {
  const prof = state.stage.nodeProfiles[node.kind];
  const doc = computeDoctrineModifiers(state.empire);
  node.hp -= Math.max(0.5, damage);
  node.hitShake = 1;

  if (byPlayer) {
    cb?.onSfx?.('chop');
    triggerFeverGain(state, 4.5, cb);
  }
  spawnParticles(state, node.x, node.y, prof.color, 6, 'rect', 120);

  const gained: Record<CarryItemId, number> = { wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0 };

  if (node.hp <= 0) {
    const yieldMult = byPlayer ? getHarvestYieldMultiplier(state) : crewYieldMult;
    for (const [k, amt] of Object.entries(prof.yields)) {
      if (typeof amt !== 'number' || amt <= 0) continue;
      const itemId = k as CarryItemId;
      const raw = amt * yieldMult;
      const finalAmt = Math.max(1, Math.floor(raw) + (Math.random() < raw % 1 ? 1 : 0));
      gained[itemId] += finalAmt;
      if (byPlayer) {
        addDirectToInventory(state.player.carriedStack, state.inventory, itemId, finalAmt);
        // Commerce Doctrine instant ice-trading dividend (replaces old bonfire drop-off bonus!)
        if (itemId === 'ice' && doc.surplusSellMult > 1) {
          const bonusCash = Math.max(
            1,
            Math.round(finalAmt * getItemDef('ice').baseValue * (doc.surplusSellMult - 1))
          );
          state.inventory.cash += bonusCash;
          state.totalCashEarned += bonusCash;
          cb?.onSfx?.('cash');
          spawnFloatingText(state, node.x, node.y - 44, `💰 氷交易 +${state.hqLevel <= 3 ? '🪙' : '💵'}${bonusCash}`, '#4ade80', 1.0);
        }
        for (let i = 0; i < Math.min(3, finalAmt); i++) {
          spawnFlyingItem(
            state,
            itemId,
            node.x + (Math.random() - 0.5) * 18,
            node.y,
            state.player.x,
            state.player.y - 28,
            0.25 + i * 0.04
          );
        }
      }
    }

    if (byPlayer) {
      const label = Object.entries(gained)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `+${getItemDef(k as ItemId).icon}${v}`)
        .join(' ');
      if (label) {
        spawnFloatingText(state, node.x, node.y - 26, label, '#fde68a', 1.08);
      }

      const cashBonus =
        node.kind === 'golden_bonus'
          ? state.stage.goldenBonus.baseCashYield + state.hqLevel * state.stage.goldenBonus.cashPerEra
          : prof.cashYield;
      if (cashBonus > 0) {
        state.inventory.cash += cashBonus;
        state.totalCashEarned += cashBonus;
        cb?.onSfx?.('cash');
        spawnCelebrationConfetti(state, node.x, node.y, 18);
        spawnFloatingText(state, node.x, node.y - 52, `✨ +${state.hqLevel <= 3 ? '🪙' : '💵'}${cashBonus}！`, '#4ade80', 1.25);
      }
      triggerFeverGain(state, 9, cb);
    }

    if (node.kind === 'golden_bonus') {
      const idx = state.nodes.indexOf(node);
      if (idx >= 0) state.nodes.splice(idx, 1);
    } else {
      node.respawnTimer = Math.max(2.5, prof.respawnSec * doc.nodeRespawnMult);
      node.hp = node.maxHp;
    }
  } else if (byPlayer) {
    // Instant gratification: +1 primary item on first hit directly into unlimited inventory
    if (Math.random() < 0.45) {
      addDirectToInventory(state.player.carriedStack, state.inventory, prof.primaryItem, 1);
      spawnFlyingItem(state, prof.primaryItem, node.x, node.y, state.player.x, state.player.y - 28, 0.24);
      spawnFloatingText(state, node.x, node.y - 22, `+${getItemDef(prof.primaryItem).icon}1`, '#fde68a', 0.92);
    }
  }
  return gained;
}

function updateResourceNodesAndObstacles(state: GameState, dt: number): void {
  const speedMult = Math.max(0.25, state.resourceSpeedMult || 1.0);
  for (const n of state.nodes) {
    if (n.hitShake > 0) n.hitShake = Math.max(0, n.hitShake - dt * 6);
    if (n.lockedWarnTimer > 0) n.lockedWarnTimer = Math.max(0, n.lockedWarnTimer - dt);
    if (n.respawnTimer > 0) {
      n.respawnTimer -= dt * speedMult;
      if (n.respawnTimer <= 0) {
        n.respawnTimer = 0;
        n.hp = n.maxHp;
        n.hitShake = 0.6;
        spawnParticles(state, n.x, n.y, '#fef3c7', 5, 'circle', 60);
      }
    }
  }
  for (const o of state.obstacles) {
    if (o.hitShake > 0) o.hitShake = Math.max(0, o.hitShake - dt * 6);
    if (o.lockedWarnTimer > 0) o.lockedWarnTimer = Math.max(0, o.lockedWarnTimer - dt);
  }
}

function updateFacilities(state: GameState, dt: number, cb?: SimCallbacks): void {
  const incomeMult = getIncomeMultiplier(state);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const speedMult = Math.max(0.25, state.resourceSpeedMult || 1.0);
  const fortressAutoMult = getFortressAutoSpeedMult(state);
  const instantAutoCollect = state.hqLevel >= 5;

  // Era 4 Signature Ability: Steam Railway Remote Cash Stream (every 8s, auto-transfers 50% of all pending cash!)
  if (state.hqLevel === 4) {
    state.remoteStreamTimer += dt;
    if (state.remoteStreamTimer >= 8.0) {
      state.remoteStreamTimer -= 8.0;
      let streamedTotal = 0;
      for (const def of state.stage.facilities) {
        const fs = state.facilities[def.id];
        if (!fs.built || fs.pendingCash < 2) continue;
        const amt = Math.floor(fs.pendingCash * 0.5);
        if (amt >= 1) {
          fs.pendingCash -= amt;
          streamedTotal += amt;
          spawnFlyingItem(state, 'cash', fs.cashPileX, fs.cashPileY, state.stage.hqX, state.stage.hqY - 18, 0.45);
        }
      }
      if (streamedTotal > 0) {
        state.inventory.cash += streamedTotal;
        state.totalCashEarned += streamedTotal;
        cb?.onSfx?.('cash');
        spawnFloatingText(
          state,
          state.stage.hqX,
          state.stage.hqY - 62,
          `🚂 遠隔送金 +${state.hqLevel <= 3 ? '🪙' : '💵'}${streamedTotal}`,
          '#4ade80',
          1.05
        );
      }
    }
  }

  for (const def of state.stage.facilities) {
    const fs = state.facilities[def.id];
    if (!fs.built) continue;

    const pos = getFacilityWorldPos(state, def);
    if (fs.buildPopAnim > 0) fs.buildPopAnim = Math.max(0, fs.buildPopAnim - dt * 2.5);
    if (fs.flashTimer > 0) fs.flashTimer = Math.max(0, fs.flashTimer - dt * 3);
    if (fs.muzzleFlashTimer > 0) fs.muzzleFlashTimer = Math.max(0, fs.muzzleFlashTimer - dt);
    if (fs.underAttackTimer > 0) fs.underAttackTimer = Math.max(0, fs.underAttackTimer - dt);

    if (fs.damaged) {
      if (Math.random() < dt * 2.2) {
        spawnParticles(state, pos.x + (Math.random() - 0.5) * 26, pos.y - 18, '#475569', 1, 'smoke', 22);
      }
      continue;
    }

    // Intact facilities gently auto-repair once raiders are repelled (fast repair if Boss stands nearby)
    if (fs.hp < fs.maxHp && fs.underAttackTimer <= 0) {
      const bossNear = Math.hypot(state.player.x - pos.x, state.player.y - pos.y) < 130;
      fs.hp = Math.min(fs.maxHp, fs.hp + (bossNear ? 28 : 6) * dt);
    }

    const hasOperator = isFacilityOperated(state, def.id);
    const tierStats = getFacilityTierStats(def, fs.eraTier, hasOperator);
    const autoCollectHere = instantAutoCollect || hasOperator;
    const eventProdMult =
      (state.worldEvent.activeId === 'aurora' ? 2.0 : 1.0) *
      (state.worldEvent.prodBoostTimer > 0 ? state.worldEvent.prodBoostMult : 1.0);

    if (def.kind === 'shop' || def.kind === 'vault') {
      const rateMult =
        (def.kind === 'shop' ? tech.customerSpawnMult * doc.customerSpeedMult : 1) *
        speedMult *
        tierStats.operatorCycleMult *
        eventProdMult;
      fs.cycleTimer += dt * rateMult;
      const cycle = tierStats.cycleTime;
      if (fs.cycleTimer >= cycle) {
        fs.cycleTimer -= cycle;
        if (def.kind === 'vault') {
          const earn = Math.round(tierStats.cashPerCycle * incomeMult);
          if (autoCollectHere) {
            state.inventory.cash += earn;
            state.totalCashEarned += earn;
          } else {
            const cashCap = Math.max(2000, Math.round(earn * 25));
            fs.pendingCash = Math.min(cashCap, fs.pendingCash + earn);
          }
          fs.flashTimer = 1;
          spawnParticles(state, fs.cashPileX, fs.cashPileY, '#facc15', 5, 'star', 70);
        } else {
          const activeForShop = state.customers.filter((c) => c.targetFacilityId === def.id).length;
          if (activeForShop < 4 && state.customers.length < 24) {
            spawnCustomerForShop(state, def);
          } else {
            const earn = Math.round(tierStats.cashPerCycle * incomeMult);
            if (autoCollectHere) {
              state.inventory.cash += earn;
              state.totalCashEarned += earn;
            } else {
              const cashCap = Math.max(1200, Math.round(earn * 25));
              fs.pendingCash = Math.min(cashCap, fs.pendingCash + earn);
            }
          }
        }
      }
    } else if (def.kind === 'generator') {
      // Unified hearth bonus comes solely from fortressAutoMult (no double-counting!)
      fs.cycleTimer += dt * speedMult * fortressAutoMult * tierStats.operatorCycleMult * eventProdMult;
      const cycle = tierStats.cycleTime;
      if (fs.cycleTimer >= cycle) {
        fs.cycleTimer -= cycle;
        const outputs: ReadonlyArray<
          readonly [
            number,
            'pendingWood' | 'pendingStone' | 'pendingMeat' | 'pendingFur' | 'pendingScrap' | 'pendingIce',
            CarryItemId,
          ]
        > = [
          [tierStats.woodPerCycle, 'pendingWood', 'wood'],
          [tierStats.stonePerCycle, 'pendingStone', 'stone'],
          [tierStats.meatPerCycle, 'pendingMeat', 'meat'],
          [tierStats.furPerCycle, 'pendingFur', 'fur'],
          [tierStats.scrapPerCycle, 'pendingScrap', 'scrap'],
          [tierStats.icePerCycle, 'pendingIce', 'ice'],
        ];
        for (const [perCycle, field, itemId] of outputs) {
          if (perCycle <= 0) continue;
          const produced = Math.max(1, Math.round(perCycle * doc.generatorYieldMult));
          if (autoCollectHere) {
            state.inventory[itemId] += produced;
          } else {
            const matCap = Math.max(60, Math.round(produced * 20));
            fs[field] = Math.min(matCap, fs[field] + produced);
          }
        }
        // Higher-era secondary cash yield (e.g. hunter_lodge Tier 4+)
        if (tierStats.secondaryCashPerCycle > 0) {
          const bonusCash = Math.round(tierStats.secondaryCashPerCycle * incomeMult);
          if (autoCollectHere) {
            state.inventory.cash += bonusCash;
            state.totalCashEarned += bonusCash;
          } else {
            const cashCap = Math.max(1200, Math.round(bonusCash * 25));
            fs.pendingCash = Math.min(cashCap, fs.pendingCash + bonusCash);
          }
        }
        fs.flashTimer = 1;
        spawnParticles(state, fs.cashPileX, fs.cashPileY, def.color, 4, 'rect', 60);
      }
    } else if (def.kind === 'turret') {
      if (fs.turretCooldown > 0) fs.turretCooldown -= dt;
      if (fs.turretCooldown <= 0 && state.raiders.length > 0) {
        const effTower = computeEffectiveTowerStats(tierStats, fs.towerBranch, fs.towerLevel);
        const range = effTower.range * doc.turretRangeMult;
        let target: Raider | null = null;
        let bestScore = Infinity;
        for (const r of state.raiders) {
          const d = Math.hypot(r.x - pos.x, r.y - pos.y);
          if (d >= range) continue;
          // Prioritize active base raiders & era bosses over distant camp guards (classic TD target priority)
          const score = r.eraBossId ? d * 0.4 : r.campId === null && !r.fleeing ? d * 0.55 : d;
          if (score < bestScore) {
            bestScore = score;
            target = r;
          }
        }
        if (target) {
          const muzzleX = pos.x;
          const muzzleY = pos.y - 26;
          const ang = Math.atan2(target.y - 12 - muzzleY, target.x - muzzleX);
          fs.turretAngle = ang;
          fs.turretCooldown = effTower.cycleTime;
          fs.flashTimer = 0.8;
          fs.muzzleFlashTimer = 0.22;
          const speed = effTower.projectileSpeed;
          const branchColor = effTower.branchSpec?.color;
          state.projectiles.push({
            id: state.nextEntityId++,
            x: muzzleX + Math.cos(ang) * 20,
            y: muzzleY + Math.sin(ang) * 14,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            targetId: target.id,
            damage: Math.round(effTower.damage * doc.turretDamageMult),
            color:
              branchColor ??
              (def.id === 'laser_turret_north' || fs.eraTier >= 5
                ? '#a855f7'
                : def.id === 'turret_west'
                ? '#38bdf8'
                : '#f97316'),
            radius:
              fs.towerBranch === 'sniper'
                ? 8
                : fs.towerBranch === 'rapid'
                ? 5
                : def.id === 'laser_turret_north' || fs.eraTier >= 5
                ? 7
                : def.id === 'turret_west'
                ? 6
                : 8,
            life: effTower.branchSpec?.branch === 'sniper' ? 1.8 : 1.4,
            branch: fs.towerBranch,
            splashRadius: effTower.splashRadius,
            slowRatio: effTower.slowRatio,
            slowDuration: effTower.slowDuration,
          });
          cb?.onSfx?.('shoot');
        }
      }
    }
  }
}

function spawnCustomerForShop(state: GameState, def: FacilityDef): void {
  const archetype = MOB_ARCHETYPES[Math.floor(Math.random() * MOB_ARCHETYPES.length)];
  const mobDef = MOBS[archetype];
  const ang = Math.random() * Math.PI * 2;
  const dist = Math.max(getWarmRadius(state) + 70, 380);
  const startX = clamp(state.stage.hqX + Math.cos(ang) * dist, 150, state.stage.worldWidth - 150);
  const startY = clamp(state.stage.hqY + Math.sin(ang) * dist, 150, state.stage.worldHeight - 150);
  const pos = getFacilityWorldPos(state, def);

  const initFacing = pos.x >= startX ? 1 : -1;
  state.customers.push({
    id: state.nextEntityId++,
    archetype,
    x: startX,
    y: startY,
    targetFacilityId: def.id,
    state: 'walking_in',
    timer: 0,
    shirtColor: mobDef.shirtColor,
    hairColor: mobDef.hairColor,
    facing: initFacing,
    facingVisual: initFacing,
    moveAngle: Math.atan2(pos.y - startY, pos.x - startX),
    walkPhase: Math.random() * 6,
    exitX: startX,
    exitY: startY,
  });
}

function updateCustomers(state: GameState, dt: number, cb?: SimCallbacks): void {
  const incomeMult = getIncomeMultiplier(state);
  const doc = computeDoctrineModifiers(state.empire);
  const instantAutoCollect = state.hqLevel >= 5;

  for (let i = state.customers.length - 1; i >= 0; i--) {
    const c = state.customers[i];
    const def = getStage1FacilityDef(c.targetFacilityId);
    if (!def) {
      state.customers.splice(i, 1);
      continue;
    }
    const pos = getFacilityWorldPos(state, def);
    const mobDef = MOBS[c.archetype];
    const speed = mobDef.walkSpeed * doc.customerSpeedMult;

    if (c.state === 'walking_in') {
      const tx = pos.padX + Math.sin(c.id) * 18;
      const ty = pos.padY - 12;
      const dx = tx - c.x;
      const dy = ty - c.y;
      const d = Math.hypot(dx, dy);
      if (d < 14) {
        c.state = 'buying';
        c.timer = 0.7;
      } else {
        c.x += (dx / d) * speed * dt;
        c.y += (dy / d) * speed * dt;
        c.facing = dx >= 0 ? 1 : -1;
        c.moveAngle = Math.atan2(dy, dx);
        c.walkPhase += dt * 10;
      }
    } else if (c.state === 'buying') {
      c.timer -= dt;
      if (c.timer <= 0) {
        const fs = state.facilities[def.id];
        const hasOp = isFacilityOperated(state, def.id);
        const tierStats = getFacilityTierStats(def, fs.eraTier, hasOp);
        const earn = Math.max(1, Math.round(tierStats.cashPerCycle * mobDef.spendMult * incomeMult));
        if (instantAutoCollect || hasOp) {
          state.inventory.cash += earn;
          state.totalCashEarned += earn;
        } else {
          const cashCap = Math.max(1500, Math.round(earn * 25));
          fs.pendingCash = Math.min(cashCap, fs.pendingCash + earn);
        }
        fs.flashTimer = 0.7;
        spawnParticles(state, fs.cashPileX, fs.cashPileY, '#4ade80', 4, 'circle', 65);

        // Culture Empire bonus: appreciative citizens drop direct tips!
        if (doc.mobTipChance > 0 && Math.random() < doc.mobTipChance * mobDef.tipWeight) {
          const tip = Math.max(2, Math.round(earn * doc.mobTipCashMult));
          state.inventory.cash += tip;
          state.totalCashEarned += tip;
          cb?.onSfx?.('cash');
          spawnFloatingText(state, c.x, c.y - 38, `👑 おひねり +${state.hqLevel <= 3 ? '🪙' : '💵'}${tip}`, '#e879f9', 0.95);
        }

        c.state = 'walking_out';
      }
    } else {
      const dx = c.exitX - c.x;
      const dy = c.exitY - c.y;
      const d = Math.hypot(dx, dy);
      if (d < 20) {
        state.customers.splice(i, 1);
        continue;
      } else {
        c.x += (dx / d) * (speed * 1.05) * dt;
        c.y += (dy / d) * (speed * 1.05) * dt;
        c.facing = dx >= 0 ? 1 : -1;
        c.moveAngle = Math.atan2(dy, dx);
        c.walkPhase += dt * 10;
      }
    }
    c.facingVisual += (c.facing - c.facingVisual) * Math.min(1, dt * 14);
  }
}

// Crew build/development is now driven exclusively by explicit player-assigned roles (`h.assignment`).

function updateHenchmen(state: GameState, dt: number, cb?: SimCallbacks): void {
  const playerTier = getPlayerToolTier(state);
  const tech = computeTechBonuses(state.unlockedTechIds);
  const doc = computeDoctrineModifiers(state.empire);
  const allyCombatMult = getAllyCombatMultiplier(state);
  const stage = state.stage;
  const warmR = getWarmRadius(state);

  // Track slot claims so gathering/defending crew spread cleanly without overlapping
  let defendersAssigned = 0;
  const claimedNodeIds = new Set<string>();
  const claimedFacIds = new Set<string>();

  for (const h of state.henchmen) {
    const allyDef = ALLIES[h.allyId];
    const roleBonus = getCrewRoleBonuses(h.assignment);
    const speed = getHenchmanSpeed(state, (allyDef?.speedMult ?? 1) * 1.18);
    h.maxCarry = (allyDef?.baseCarry ?? 6) + tech.crewCarryBonus;
    if (h.swingAnim > 0) h.swingAnim = Math.max(0, h.swingAnim - dt * 5);
    if (h.actionCooldown > 0) h.actionCooldown -= dt;
    h.facingVisual += (h.facing - h.facingVisual) * Math.min(1, dt * 14);

    // -------------------------------------------------------------------------
    // ROLE 1: Dedicated Facility Operator (operate)
    // Stations at assigned built facility: +45% shop/gen speed + auto-collect,
    // +35% turret fire/dmg, or +35% support aura! NEVER spends player inventory!
    // -------------------------------------------------------------------------
    if (h.assignment.kind === 'operate') {
      const targetDef = getStage1FacilityDef(h.assignment.facilityId);
      const fs = targetDef ? state.facilities[targetDef.id] : undefined;
      if (!targetDef || !fs || !fs.built) {
        h.assignment = { kind: 'gather' };
      } else {
        const pos = getFacilityWorldPos(state, targetDef);
        const stationX = pos.x + 28;
        const stationY = pos.y + 18;
        const dx = stationX - h.x;
        const dy = stationY - h.y;
        const d = Math.hypot(dx, dy);
        if (d > 26) {
          h.state = 'collect_hut';
          h.x += (dx / d) * speed * dt;
          h.y += (dy / d) * speed * dt;
          h.facing = dx >= 0 ? 1 : -1;
          h.walkPhase += dt * 10;
        } else if (fs.damaged) {
          h.state = 'idle';
          h.facing = pos.x >= h.x ? 1 : -1;
        } else {
          h.state = 'operate_facility';
          h.facing = pos.x >= h.x ? 1 : -1;
          h.walkPhase += dt * 3;
          // Auto-collect any existing pending pile directly into player inventory!
          if (h.actionCooldown <= 0) {
            h.actionCooldown = 1.15;
            h.swingAnim = 0.7;
            if (fs.pendingCash >= 1) {
              const amt = Math.floor(fs.pendingCash);
              fs.pendingCash -= amt;
              state.inventory.cash += amt;
              state.totalCashEarned += amt;
              spawnFlyingItem(state, 'cash', fs.cashPileX, fs.cashPileY, stage.hqX, stage.hqY - 18, 0.3);
              spawnFloatingText(state, fs.cashPileX, fs.cashPileY - 22, `🏪 +${state.hqLevel <= 3 ? '🪙' : '💵'}${amt}`, '#4ade80', 0.9);
            }
            let collectedTotal = 0;
            let lastItem: CarryItemId = 'wood';
            for (const [field, itemId] of [
              ['pendingWood', 'wood'],
              ['pendingStone', 'stone'],
              ['pendingMeat', 'meat'],
              ['pendingFur', 'fur'],
              ['pendingScrap', 'scrap'],
              ['pendingIce', 'ice'],
            ] as const) {
              const amt = Math.floor(fs[field]);
              if (amt >= 1) {
                fs[field] -= amt;
                state.inventory[itemId] += amt;
                collectedTotal += amt;
                lastItem = itemId;
              }
            }
            if (collectedTotal > 0) {
              spawnFlyingItem(state, lastItem, fs.cashPileX, fs.cashPileY, stage.hqX, stage.hqY - 16, 0.3);
              spawnFloatingText(
                state,
                fs.cashPileX,
                fs.cashPileY - 24,
                `🏪 +${getItemDef(lastItem).icon}${collectedTotal}`,
                '#fde68a',
                0.88
              );
            } else {
              spawnParticles(state, pos.x, pos.y - 16, '#fbbf24', 2, 'star', 45);
            }
          }
        }
        continue;
      }
    }

    // -------------------------------------------------------------------------
    // ROLE 2: Dedicated Combat / Fortress Defender (defend)
    // 620px intercept radius, +45% attack damage, +35% max HP, hunts hostile wildlife!
    // Never spends Boss's resources!
    // -------------------------------------------------------------------------
    if (h.assignment.kind === 'defend') {
      let target: Raider | null = null;
      let bestD = 620;
      for (const r of state.raiders) {
        const dFromHq = Math.hypot(r.x - stage.hqX, r.y - stage.hqY);
        const dFromMe = Math.hypot(r.x - h.x, r.y - h.y);
        if ((r.campId === null || dFromHq < warmR + 240 || dFromMe < 300) && dFromMe < bestD) {
          bestD = dFromMe;
          target = r;
        }
      }
      if (target) {
        h.state = 'chase_raider';
        const dx = target.x - h.x;
        const dy = target.y - h.y;
        const d = Math.hypot(dx, dy);
        if (d > 42) {
          h.x += (dx / d) * (speed * 1.18) * dt;
          h.y += (dy / d) * (speed * 1.18) * dt;
          h.facing = dx >= 0 ? 1 : -1;
          h.walkPhase += dt * 11;
        } else if (h.actionCooldown <= 0) {
          h.actionCooldown = 0.48;
          h.swingAnim = 1;
          h.facing = dx >= 0 ? 1 : -1;
          const dmg = Math.round(
            getBaseBodyguardDamage(state.upgrades.power) *
              roleBonus.attackDamageMult *
              allyCombatMult *
              doc.combatAttackMult *
              tech.combatDamageMult
          );
          damageRaider(state, target, dmg, h.x, h.y, cb);
          cb?.onSfx?.('bonk');
        }
      } else {
        // Intercept hostile wildlife near territory when no raiders are present
        let wildTarget: WildAnimal | null = null;
        let bestWildD = 420;
        for (const a of state.wildlife) {
          if (a.species === 'rabbit') continue;
          if (!isWorldPosRevealed(state, a.x, a.y)) continue;
          const dFromHq = Math.hypot(a.x - stage.hqX, a.y - stage.hqY);
          const dFromMe = Math.hypot(a.x - h.x, a.y - h.y);
          if (dFromHq < warmR + 260 && dFromMe < bestWildD) {
            bestWildD = dFromMe;
            wildTarget = a;
          }
        }
        if (wildTarget) {
          h.state = 'chase_raider';
          const dx = wildTarget.x - h.x;
          const dy = wildTarget.y - h.y;
          const d = Math.hypot(dx, dy);
          if (d > 44) {
            h.x += (dx / d) * (speed * 1.1) * dt;
            h.y += (dy / d) * (speed * 1.1) * dt;
            h.facing = dx >= 0 ? 1 : -1;
            h.walkPhase += dt * 10.5;
          } else if (h.actionCooldown <= 0) {
            h.actionCooldown = 0.52;
            h.swingAnim = 1;
            h.facing = dx >= 0 ? 1 : -1;
            const dmg = Math.round(
              getBaseBodyguardDamage(state.upgrades.power) *
                roleBonus.attackDamageMult *
                allyCombatMult *
                doc.combatAttackMult *
                tech.combatDamageMult
            );
            damageWildAnimal(state, wildTarget, dmg, h.x, h.y, cb);
            cb?.onSfx?.('bonk');
          }
        } else {
          h.state = 'idle';
          const patrolAngle = state.time * 0.55 + (h.id.charCodeAt(0) % 7);
          const patrolX = stage.hqX + Math.cos(patrolAngle) * 205;
          const patrolY = stage.hqY + Math.sin(patrolAngle) * 165;
          const dx = patrolX - h.x;
          const dy = patrolY - h.y;
          const d = Math.hypot(dx, dy);
          if (d > 10) {
            h.x += (dx / d) * (speed * 0.68) * dt;
            h.y += (dy / d) * (speed * 0.68) * dt;
            h.facing = dx >= 0 ? 1 : -1;
            h.walkPhase += dt * 7;
          }
        }
      }
      continue;
    }

    // -------------------------------------------------------------------------
    // ROLE 3: Explicitly Assigned Facility Builder (build_facility)
    // ONLY crew explicitly assigned by the player build/spend on that specific facility!
    // -------------------------------------------------------------------------
    if (h.assignment.kind === 'build_facility') {
      const targetDef = getStage1FacilityDef(h.assignment.facilityId);
      const fs = targetDef ? state.facilities[targetDef.id] : undefined;
      if (!targetDef || !fs || fs.built) {
        h.assignment = { kind: 'gather' };
      } else if (isFacilityUnlockedNow(state, targetDef)) {
        const pos = getFacilityWorldPos(state, targetDef);
        const rem = getRemainingCost(targetDef.cost, fs.paid);
        const canContribute = ITEM_IDS.some((id) => (rem[id] ?? 0) > 0 && state.inventory[id] > 0);
        if (canContribute) {
          h.state = 'build_assist';
          const dx = pos.padX - h.x;
          const dy = pos.padY - h.y;
          const d = Math.hypot(dx, dy);
          if (d < 52) {
            if (h.actionCooldown <= 0) {
              for (const itemId of ITEM_IDS) {
                const need = rem[itemId] ?? 0;
                if (need <= 0 || state.inventory[itemId] <= 0) continue;
                const stepAmt = Math.min(
                  need,
                  state.inventory[itemId],
                  Math.max(1, Math.ceil((targetDef.cost[itemId] ?? 18) / 18))
                );
                state.inventory[itemId] -= stepAmt;
                fs.paid[itemId] = (fs.paid[itemId] ?? 0) + stepAmt;
                h.actionCooldown = 0.28;
                h.swingAnim = 1;
                spawnFlyingItem(state, itemId, h.x, h.y - 22, pos.padX, pos.padY - 8, 0.22);
                spawnParticles(state, pos.padX, pos.padY, '#fde047', 4, 'rect', 70);

                if (isCostSatisfied(targetDef.cost, fs.paid)) {
                  fs.built = true;
                  fs.buildPopAnim = 1;
                  addEmpireScore(state.empire, targetDef.doctrineAffinity, targetDef.doctrineScorePoints);
                  state.groundCacheDirty = true;
                  h.assignment = { kind: 'gather' };
                  cb?.onSfx?.('buildComplete');
                  spawnCelebrationConfetti(state, pos.x, pos.y, 24);
                  spawnFloatingText(
                    state,
                    pos.x,
                    pos.y - 54,
                    `🔨 ${h.name}が担当の${targetDef.shortName}を完成！`,
                    '#fef08a',
                    1.15
                  );
                  if (targetDef.kind === 'henchman' || targetDef.kind === 'bodyguard') {
                    spawnHenchmanForFacility(state, targetDef.id);
                  }
                  cb?.onSave?.(state);
                }
                break;
              }
            }
          } else {
            h.x += (dx / d) * speed * dt;
            h.y += (dy / d) * speed * dt;
            h.facing = dx >= 0 ? 1 : -1;
            h.walkPhase += dt * 10;
          }
          continue;
        }
      }
      // If assigned facility is waiting on resources, fall through to gather resources cleanly!
    }

    // -------------------------------------------------------------------------
    // ROLE 4: Explicitly Assigned HQ / Bonfire Developer (develop_hq)
    // Tends Era 1 Bonfire & develops Bonfire / HQ Era upgrades when explicitly assigned!
    // -------------------------------------------------------------------------
    if (h.assignment.kind === 'develop_hq') {
      // 4a. Era 1 Bonfire Stoking
      const hasWoodToStoke = state.inventory.wood >= 1 || h.carriedStack.includes('wood');
      if (state.hqLevel === 1 && state.primitive.bonfireFuel < 78 && hasWoodToStoke) {
        h.state = 'stoke_fire';
        const dx = stage.hqX - h.x;
        const dy = stage.hqY - h.y;
        const d = Math.hypot(dx, dy);
        if (d < 86) {
          if (h.actionCooldown <= 0) {
            let spent = false;
            const carriedIdx = h.carriedStack.indexOf('wood');
            if (carriedIdx >= 0) {
              h.carriedStack.splice(carriedIdx, 1);
              spent = true;
            } else if (state.inventory.wood >= 1) {
              state.inventory.wood -= 1;
              spent = true;
            }
            if (spent) {
              h.actionCooldown = 0.65;
              h.swingAnim = 1;
              state.primitive.bonfireFuel = Math.min(100, state.primitive.bonfireFuel + FUEL_PER_WOOD);
              state.groundCacheDirty = true;
              spawnFlyingItem(state, 'wood', h.x, h.y - 20, stage.hqX, stage.hqY - 12, 0.24);
              spawnParticles(state, stage.hqX, stage.hqY - 12, '#fb923c', 6, 'circle', 75);
              spawnFloatingText(state, stage.hqX, stage.hqY - 52, `🔥 ${h.name} 薪くべ担当！`, '#fdba74', 0.88);
            }
          }
        } else {
          h.x += (dx / d) * (speed * 1.1) * dt;
          h.y += (dy / d) * (speed * 1.1) * dt;
          h.facing = dx >= 0 ? 1 : -1;
          h.walkPhase += dt * 10.5;
        }
        continue;
      }

      // 4b. Era 1 Bonfire Upgrade Development (Lv 1 -> 5)
      if (state.hqLevel === 1 && state.primitive.tutorialStep >= 6 && state.primitive.bonfireLevel < 5) {
        const bonfireCost = getBonfireUpgradeCost(state.primitive.bonfireLevel);
        if (bonfireCost) {
          const rem = getRemainingCost(bonfireCost, state.primitive.bonfirePaid);
          const canContribute = ITEM_IDS.some((id) => (rem[id] ?? 0) > 0 && state.inventory[id] > 0);
          if (canContribute) {
            h.state = 'build_assist';
            const dx = stage.hqPadX - h.x;
            const dy = stage.hqPadY - h.y;
            const d = Math.hypot(dx, dy);
            if (d < 52) {
              if (h.actionCooldown <= 0) {
                for (const itemId of ITEM_IDS) {
                  const need = rem[itemId] ?? 0;
                  if (need <= 0 || state.inventory[itemId] <= 0) continue;
                  const stepAmt = Math.min(
                    need,
                    state.inventory[itemId],
                    Math.max(1, Math.ceil((bonfireCost[itemId] ?? 18) / 18))
                  );
                  state.inventory[itemId] -= stepAmt;
                  state.primitive.bonfirePaid[itemId] = (state.primitive.bonfirePaid[itemId] ?? 0) + stepAmt;
                  h.actionCooldown = 0.28;
                  h.swingAnim = 1;
                  spawnFlyingItem(state, itemId, h.x, h.y - 22, stage.hqPadX, stage.hqPadY - 8, 0.22);
                  if (isCostSatisfied(bonfireCost, state.primitive.bonfirePaid)) {
                    state.primitive.bonfireLevel = Math.min(5, state.primitive.bonfireLevel + 1) as typeof state.primitive.bonfireLevel;
                    state.primitive.bonfirePaid = {};
                    state.primitive.bonfireFuel = 100;
                    state.hqPopAnim = 1;
                    state.groundCacheDirty = true;
                    cb?.onSfx?.('rankUp');
                    spawnCelebrationConfetti(state, stage.hqX, stage.hqY - 18, 30);
                    spawnFloatingText(state, stage.hqX, stage.hqY - 72, `🏗️ ${h.name}が大焚き火 Lv.${state.primitive.bonfireLevel}を完成！`, '#fdba74', 1.25);
                    cb?.onSave?.(state);
                  }
                  break;
                }
              }
            } else {
              h.x += (dx / d) * speed * dt;
              h.y += (dy / d) * speed * dt;
              h.facing = dx >= 0 ? 1 : -1;
              h.walkPhase += dt * 10;
            }
            continue;
          }
        }
      }

      // 4c. HQ Era Upgrade / Era 6 Monument Development
      if (isHqUpgradeReadyToShow(state)) {
        const hqDef = getStage1HqDef(state.hqLevel);
        const rem = getRemainingCost(hqDef.upgradeCost, state.hqPaid);
        const canContribute = ITEM_IDS.some((id) => (rem[id] ?? 0) > 0 && state.inventory[id] > 0);
        if (canContribute) {
          h.state = 'build_assist';
          const dx = stage.hqPadX - h.x;
          const dy = stage.hqPadY - h.y;
          const d = Math.hypot(dx, dy);
          if (d < 52) {
            if (h.actionCooldown <= 0) {
              for (const itemId of ITEM_IDS) {
                const need = rem[itemId] ?? 0;
                if (need <= 0 || state.inventory[itemId] <= 0) continue;
                const stepAmt = Math.min(
                  need,
                  state.inventory[itemId],
                  Math.max(1, Math.ceil((hqDef.upgradeCost[itemId] ?? 18) / 18))
                );
                state.inventory[itemId] -= stepAmt;
                state.hqPaid[itemId] = (state.hqPaid[itemId] ?? 0) + stepAmt;
                h.actionCooldown = 0.28;
                h.swingAnim = 1;
                spawnFlyingItem(state, itemId, h.x, h.y - 22, stage.hqPadX, stage.hqPadY - 8, 0.22);
                if (isCostSatisfied(hqDef.upgradeCost, state.hqPaid)) {
                  triggerEraBossOrAdvance(state, cb);
                }
                break;
              }
            }
          } else {
            h.x += (dx / d) * speed * dt;
            h.y += (dy / d) * speed * dt;
            h.facing = dx >= 0 ? 1 : -1;
            h.walkPhase += dt * 10;
          }
          continue;
        }
      }
    }

    // -------------------------------------------------------------------------
    // DEFAULT ROLE (gather): Resource Acquisition Specialist (+35% speed, +25% yield!)
    // Unassigned / gather crew NEVER spend Boss's resources!
    // 1. Emergency Base Intruder Repel -> 2. Return Full Stack -> 3. Collect Piles -> 4. Harvest Nodes
    // -------------------------------------------------------------------------

    // Priority 1: Emergency repel intruding base raiders (up to 2 fallback responders)
    if (defendersAssigned < 2 && state.raiders.length > 0) {
      let intruder: Raider | null = null;
      let bestD = 320;
      for (const r of state.raiders) {
        if (r.fleeing) continue;
        const dHq = Math.hypot(r.x - stage.hqX, r.y - stage.hqY);
        const dMe = Math.hypot(r.x - h.x, r.y - h.y);
        if (r.campId === null && dHq < warmR + 140 && dMe < bestD) {
          bestD = dMe;
          intruder = r;
        }
      }
      if (intruder) {
        defendersAssigned += 1;
        h.state = 'chase_raider';
        const dx = intruder.x - h.x;
        const dy = intruder.y - h.y;
        const d = Math.hypot(dx, dy);
        if (d > 40) {
          h.x += (dx / d) * (speed * 1.1) * dt;
          h.y += (dy / d) * (speed * 1.1) * dt;
          h.facing = dx >= 0 ? 1 : -1;
          h.walkPhase += dt * 11;
        } else if (h.actionCooldown <= 0) {
          h.actionCooldown = 0.72;
          h.swingAnim = 1;
          h.facing = dx >= 0 ? 1 : -1;
          const dmg = Math.max(
            10,
            Math.round(getBaseBodyguardDamage(state.upgrades.power) * 0.55 * allyCombatMult)
          );
          damageRaider(state, intruder, dmg, h.x, h.y, cb);
          cb?.onSfx?.('bonk');
        }
        continue;
      }
    }

    // Priority 2: Return carried stack to central HQ storage when carrying full load
    if (h.carriedStack.length >= h.maxCarry) {
      h.state = 'return_wood';
    }

    if (h.state === 'return_wood') {
      const dx = stage.hqX - h.x;
      const dy = stage.hqY - h.y;
      const d = Math.hypot(dx, dy);
      if (d < 78) {
        const moved = stashAllCarried(h.carriedStack, state.inventory);
        const total =
          moved.wood + moved.stone + moved.meat + moved.fur + moved.scrap + moved.ice;
        if (total > 0) {
          const vis: CarryItemId =
            moved.stone > 0 ? 'stone' : moved.meat > 0 ? 'meat' : moved.fur > 0 ? 'fur' : 'wood';
          spawnFlyingItem(state, vis, h.x, h.y - 20, stage.hqX, stage.hqY - 12, 0.25);
          spawnFloatingText(state, stage.hqX, stage.hqY - 46, `📦 ${h.name} +${total}`, '#fde68a', 0.85);
        }
        h.state = 'idle';
      } else {
        h.x += (dx / d) * speed * dt;
        h.y += (dy / d) * speed * dt;
        h.facing = dx >= 0 ? 1 : -1;
        h.walkPhase += dt * 10;
      }
      continue;
    }

    // Priority 3: Collect Pending Cash OR Resource Piles from Built Facilities (acquiring resources!)
    let hutFac: FacilityDef | null = null;
    let bestScore = 0;
    for (const def of stage.facilities) {
      if (claimedFacIds.has(def.id)) continue;
      const fs = state.facilities[def.id];
      if (!fs.built) continue;
      const pendingMat =
        Math.floor(fs.pendingWood) +
        Math.floor(fs.pendingStone) +
        Math.floor(fs.pendingMeat) +
        Math.floor(fs.pendingFur) +
        Math.floor(fs.pendingScrap) +
        Math.floor(fs.pendingIce);
      const score =
        (fs.pendingCash >= 10 ? fs.pendingCash : 0) +
        (pendingMat >= 2 ? pendingMat * 6 : 0);
      if (score > bestScore) {
        bestScore = score;
        hutFac = def;
      }
    }
    if (hutFac) {
      claimedFacIds.add(hutFac.id);
      const fs = state.facilities[hutFac.id];
      h.state = fs.pendingCash >= 10 ? 'collect_cash' : 'collect_hut';
      const dx = fs.cashPileX - h.x;
      const dy = fs.cashPileY - h.y;
      const d = Math.hypot(dx, dy);
      if (d < 38) {
        if (fs.pendingCash >= 1) {
          const amt = Math.floor(fs.pendingCash);
          fs.pendingCash -= amt;
          state.inventory.cash += amt;
          state.totalCashEarned += amt;
          spawnFlyingItem(state, 'cash', fs.cashPileX, fs.cashPileY, stage.hqX, stage.hqY - 18, 0.32);
          spawnFloatingText(state, fs.cashPileX, fs.cashPileY - 22, `+${state.hqLevel <= 3 ? '🪙' : '💵'}${amt}`, '#4ade80', 0.92);
        }
        let collectedTotal = 0;
        let lastItem: CarryItemId = 'wood';
        for (const [field, itemId] of [
          ['pendingWood', 'wood'],
          ['pendingStone', 'stone'],
          ['pendingMeat', 'meat'],
          ['pendingFur', 'fur'],
          ['pendingScrap', 'scrap'],
          ['pendingIce', 'ice'],
        ] as const) {
          const amt = Math.floor(fs[field]);
          if (amt >= 1) {
            fs[field] -= amt;
            state.inventory[itemId] += amt;
            collectedTotal += amt;
            lastItem = itemId;
          }
        }
        if (collectedTotal > 0) {
          spawnFlyingItem(state, lastItem, fs.cashPileX, fs.cashPileY, stage.hqX, stage.hqY - 16, 0.32);
          spawnFloatingText(
            state,
            fs.cashPileX,
            fs.cashPileY - 24,
            `📦 +${getItemDef(lastItem).icon}${collectedTotal}`,
            '#bae6fd',
            0.9
          );
        }
        h.state = 'idle';
      } else {
        h.x += (dx / d) * speed * dt;
        h.y += (dy / d) * speed * dt;
        h.facing = dx >= 0 ? 1 : -1;
        h.walkPhase += dt * 10;
      }
      continue;
    }

    // Priority 4: Harvest nearest eligible revealed resource node (+35% speed & +25% yield for gather role!)
    let targetNode = h.targetNodeId
      ? state.nodes.find(
          (n) =>
            n.id === h.targetNodeId &&
            n.respawnTimer <= 0 &&
            n.requiredTier <= playerTier &&
            isWorldPosRevealed(state, n.x, n.y)
        ) ?? null
      : null;

    if (!targetNode) {
      const preferWood = state.inventory.wood < 28;
      let bestScoreNode = Infinity;
      for (const n of state.nodes) {
        if (
          n.respawnTimer > 0 ||
          n.kind === 'golden_bonus' ||
          n.requiredTier > playerTier ||
          !isWorldPosRevealed(state, n.x, n.y)
        ) {
          continue;
        }
        const d = Math.hypot(n.x - h.x, n.y - h.y);
        const crowdPenalty = claimedNodeIds.has(n.id) ? 260 : 0;
        const woodBonus = preferWood && (n.kind === 'fallen_branch' || n.kind === 'crate' || n.kind === 'timber') ? -140 : 0;
        const score = d + crowdPenalty + woodBonus;
        if (score < bestScoreNode) {
          bestScoreNode = score;
          targetNode = n;
        }
      }
      h.targetNodeId = targetNode?.id ?? null;
    }

    if (targetNode) {
      claimedNodeIds.add(targetNode.id);
      h.state = 'harvest';
      const dx = targetNode.x - h.x;
      const dy = targetNode.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 48) {
        h.x += (dx / d) * speed * dt;
        h.y += (dy / d) * speed * dt;
        h.facing = dx >= 0 ? 1 : -1;
        h.walkPhase += dt * 10;
      } else if (h.actionCooldown <= 0) {
        h.actionCooldown =
          0.5 / (Math.min(2.2, getFortressAutoSpeedMult(state)) * roleBonus.harvestSpeedMult);
        h.swingAnim = 1;
        h.facing = dx >= 0 ? 1 : -1;
        const gained = hitResourceNode(
          state,
          targetNode,
          (allyDef?.harvestPower ?? 1.4) * 1.2 * roleBonus.harvestSpeedMult,
          false,
          undefined,
          roleBonus.harvestYieldMult
        );
        for (const [k, amt] of Object.entries(gained)) {
          for (let i = 0; i < amt && h.carriedStack.length < h.maxCarry; i++) {
            h.carriedStack.push(k as CarryItemId);
          }
        }
        if (h.carriedStack.length >= h.maxCarry) {
          h.state = 'return_wood';
          h.targetNodeId = null;
        }
      }
    } else if (h.carriedStack.length > 0) {
      h.state = 'return_wood';
    } else {
      h.state = 'idle';
      const dx = h.homeX - h.x;
      const dy = h.homeY - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 16) {
        h.x += (dx / d) * (speed * 0.7) * dt;
        h.y += (dy / d) * (speed * 0.7) * dt;
        h.facing = dx >= 0 ? 1 : -1;
        h.walkPhase += dt * 7;
      }
    }
  }
}

function updateRivalCampsAndRaids(state: GameState, dt: number, cb?: SimCallbacks): void {
  const stage = state.stage;

  // 1. Check Rival Camp clear & respawn timers
  for (const camp of state.rivalCamps) {
    const campDef = stage.rivalCamps.find((c) => c.id === camp.id);
    if (!campDef) continue;
    if (camp.cleared) {
      camp.respawnTimer -= dt;
      if (camp.respawnTimer <= 0) {
        spawnEnemiesForCamp(state, camp);
      }
    } else if (camp.spawnedOnce) {
      const alive = state.raiders.some((r) => r.campId === camp.id);
      if (!alive) {
        camp.cleared = true;
        camp.respawnTimer = campDef.respawnSec;
        const doc = computeDoctrineModifiers(state.empire);
        const isEra1 = state.hqLevel === 1;
        if (!isEra1) {
          const bonusCash = Math.round(campDef.clearBonusCash * doc.enemyDropMult);
          state.inventory.cash += bonusCash;
          state.totalCashEarned += bonusCash;
        }
        addEmpireScore(state.empire, 'combat', 22);
        const bonusMap =
          isEra1 && campDef.primitiveClearBonusItems
            ? campDef.primitiveClearBonusItems
            : campDef.clearBonusItems;
        for (const [k, amt] of Object.entries(bonusMap)) {
          if (typeof amt === 'number' && amt > 0) {
            state.inventory[k as CarryItemId] += amt;
          }
        }
        if (camp.id === 'camp_z4_north_boss') {
          state.primitive.chieftainDefeated = true;
        }
        const campLabel = isEra1 ? (campDef.primitiveName ?? campDef.name) : campDef.name;
        cb?.onSfx?.('buildComplete');
        spawnCelebrationConfetti(state, camp.x, camp.y, 28);
        spawnFloatingText(
          state,
          camp.x,
          camp.y - 54,
          camp.id === 'camp_z4_north_boss'
            ? '👑 北のマンモス族長を撃破！時代の夜明けが近い！'
            : `⚔️ ${campLabel} 制圧！`,
          '#fde047',
          1.25
        );
        cb?.onSave?.(state);
      }
    }
  }

  // 2. Periodic Tower-Defense Base Raids (Era 1 Ch 3+ or Era 2+, paused during Era Boss encounter)
  const baseRaiders = state.raiders.filter((r) => r.campId === null);
  const raidsAllowed = state.hqLevel >= 2 || state.primitive.chapter >= 3;
  if (raidsAllowed && baseRaiders.length === 0 && state.eraBoss.phase === 'idle') {
    if (state.raidWave > state.primitive.raidsRepelled && state.hqLevel === 1) {
      state.primitive.raidsRepelled = state.raidWave;
    }
    state.raidTimer -= dt;
    if (state.raidTimer <= 0) {
      state.raidWave += 1;
      state.raidTimer = Math.max(58, 82 - state.hqLevel * 4);
      state.raidBannerTimer = 7;
      cb?.onSfx?.('raidAlert');

      const count = Math.min(5, 1 + Math.floor(state.hqLevel * 0.65) + Math.floor(state.raidWave / 4));
      const edgeAngle = state.raidApproachAngle;
      // Pre-roll the next wave's direction so the 10-second advance warning points accurately
      state.raidApproachAngle = Math.random() * Math.PI * 2;
      const rxRad = state.hqLevel >= 5 ? 1140 : state.hqLevel >= 3 ? 960 : 760;
      const ryRad = state.hqLevel >= 5 ? 880 : state.hqLevel >= 3 ? 740 : 580;

      for (let i = 0; i < count; i++) {
        const ang = edgeAngle + (i - count / 2) * 0.24;
        const rx = clamp(stage.hqX + Math.cos(ang) * rxRad, 150, stage.worldWidth - 150);
        const ry = clamp(stage.hqY + Math.sin(ang) * ryRad, 150, stage.worldHeight - 150);
        const arch: EnemyArchetype =
          state.hqLevel >= 5 && i === 0
            ? 'rival_boss'
            : (state.hqLevel >= 4 || (state.hqLevel === 1 && state.primitive.chapter >= 4)) && i === 0
            ? 'elite_thug'
            : i % 2 === 0
            ? 'punk_boy'
            : 'sukeban';
        const waveScale = 0.82 + state.raidWave * 0.07;
        state.raiders.push(createRaiderEntity(state, arch, rx, ry, null, waveScale));
      }
      spawnFloatingText(
        state,
        state.player.x,
        state.player.y - 68,
        state.hqLevel === 1
          ? '⚠️ 隣の蛮族が襲来！施設が壊される前に撃退せよ！'
          : '⚠️ 敵軍が襲来！施設を守り抜け！',
        '#f87171',
        1.2
      );
    }
  }

  // 3. Update all raiders (camp guards + base raiders + Era Bosses)
  for (let i = state.raiders.length - 1; i >= 0; i--) {
    const r = state.raiders[i];
    if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt * 5);
    if (r.attackCooldown > 0) r.attackCooldown -= dt;
    if (r.slowTimer > 0) {
      r.slowTimer = Math.max(0, r.slowTimer - dt);
      if (r.slowTimer <= 0) r.slowRatio = 0;
    }
    r.facingVisual += (r.facing - r.facingVisual) * Math.min(1, dt * 14);

    if (Math.hypot(r.knockbackX, r.knockbackY) > 4) {
      r.x = clamp(r.x + r.knockbackX * dt, 100, stage.worldWidth - 100);
      r.y = clamp(r.y + r.knockbackY * dt, 100, stage.worldHeight - 100);
      r.knockbackX *= Math.pow(0.05, dt);
      r.knockbackY *= Math.pow(0.05, dt);
      continue;
    }

    const effSpeed = r.speed * (r.slowTimer > 0 ? Math.max(0.25, 1 - r.slowRatio) : 1);
    const moveSpeed = r.eraBossId && r.telegraphTimer > 0 ? effSpeed * 0.22 : effSpeed;
    const distPlayer = Math.hypot(state.player.x - r.x, state.player.y - r.y);

    if (r.campId !== null) {
      // Camp guard AI: aggro when player enters camp zone, leash back to camp home
      const campDef = stage.rivalCamps.find((c) => c.id === r.campId);
      const aggroR = campDef?.aggroRadius ?? 200;
      const guardR = campDef?.guardRadius ?? 230;
      const distPlayerFromCamp = campDef
        ? Math.hypot(state.player.x - campDef.x, state.player.y - campDef.y)
        : distPlayer;

      if (distPlayerFromCamp < aggroR || distPlayer < 130) {
        if (distPlayer <= r.attackRange) {
          if (r.attackCooldown <= 0) {
            r.attackCooldown = r.attackInterval;
            const dmg = applyDamageToPlayer(state, r.attackDamage);
            if (dmg > 0) {
              cb?.onSfx?.('bonk');
              state.screenShake = Math.max(state.screenShake, 4);
              spawnFloatingText(state, state.player.x, state.player.y - 46, `-${dmg} HP`, '#ef4444', 1.0);
            }
          }
        } else if (Math.hypot(r.x - r.homeX, r.y - r.homeY) < guardR) {
          const dx = state.player.x - r.x;
          const dy = state.player.y - r.y;
          r.x += (dx / distPlayer) * effSpeed * dt;
          r.y += (dy / distPlayer) * effSpeed * dt;
          r.facing = dx >= 0 ? 1 : -1;
          r.walkPhase += dt * 10;
        }
      } else {
        const dx = r.homeX - r.x;
        const dy = r.homeY - r.y;
        const dHome = Math.hypot(dx, dy);
        if (dHome > 18) {
          r.x += (dx / dHome) * (effSpeed * 0.7) * dt;
          r.y += (dy / dHome) * (effSpeed * 0.7) * dt;
          r.facing = dx >= 0 ? 1 : -1;
          r.walkPhase += dt * 7;
        }
      }
      continue;
    }

    // Base raider / Era Boss AI: fight player if close, else march on intact built facilities
    if (!r.fleeing && distPlayer <= r.attackRange + 8) {
      if (r.attackCooldown <= 0) {
        r.attackCooldown = r.attackInterval;
        const dmg = applyDamageToPlayer(state, Math.round(r.attackDamage * (r.eraBossId ? 1.0 : 0.8)));
        if (dmg > 0) {
          cb?.onSfx?.('bonk');
          spawnFloatingText(state, state.player.x, state.player.y - 44, `-${dmg} HP`, '#ef4444', 0.96);
        }
      }
      continue;
    }

    if (r.fleeing && !r.eraBossId) {
      const ang = Math.atan2(r.y - stage.hqY, r.x - stage.hqX);
      r.x += Math.cos(ang) * (effSpeed * 1.15) * dt;
      r.y += Math.sin(ang) * (effSpeed * 1.15) * dt;
      r.facing = Math.cos(ang) >= 0 ? 1 : -1;
      r.walkPhase += dt * 11;
      if (r.x < 80 || r.x > stage.worldWidth - 80 || r.y < 80 || r.y > stage.worldHeight - 80) {
        state.raiders.splice(i, 1);
      }
      continue;
    }

    let targetFac = r.targetFacilityId ? getStage1FacilityDef(r.targetFacilityId) : undefined;
    if (!targetFac || !state.facilities[targetFac.id].built || state.facilities[targetFac.id].damaged) {
      const intactFacs = stage.facilities.filter(
        (f) => state.facilities[f.id].built && !state.facilities[f.id].damaged
      );
      if (intactFacs.length > 0) {
        // Pick the nearest intact built facility to the raider's approach vector
        let bestFac = intactFacs[0];
        let bestDist = Infinity;
        for (const cand of intactFacs) {
          const candPos = getFacilityWorldPos(state, cand);
          const cd = Math.hypot(candPos.x - r.x, candPos.y - r.y);
          if (cd < bestDist) {
            bestDist = cd;
            bestFac = cand;
          }
        }
        targetFac = bestFac;
        r.targetFacilityId = bestFac.id;
      } else {
        targetFac = undefined;
        r.targetFacilityId = null;
      }
    }

    const targetPos = targetFac ? getFacilityWorldPos(state, targetFac) : null;
    const tx = r.eraBossId && distPlayer < 260 ? state.player.x : targetPos ? targetPos.x : stage.hqX;
    const ty = r.eraBossId && distPlayer < 260 ? state.player.y : targetPos ? targetPos.y : stage.hqY;
    const dx = tx - r.x;
    const dy = ty - r.y;
    const d = Math.hypot(dx, dy);
    if (d < 44) {
      if (targetFac && targetPos && !(r.eraBossId && distPlayer < 260)) {
        const fs = state.facilities[targetFac.id];
        fs.underAttackTimer = 4.5;
        if (r.attackCooldown <= 0) {
          r.attackCooldown = r.attackInterval;
          const nearbyDefender = state.henchmen.some(
            (h) =>
              h.assignment.kind === 'defend' &&
              Math.hypot(h.x - targetPos.x, h.y - targetPos.y) < 140
          );
          const rawFacDmg = Math.max(6, Math.round(r.attackDamage * 0.65));
          const facDmg = nearbyDefender ? Math.max(4, Math.round(rawFacDmg * 0.75)) : rawFacDmg;
          fs.hp = Math.max(0, fs.hp - facDmg);
          fs.flashTimer = 0.65;
          spawnParticles(state, targetPos.x, targetPos.y - 16, '#fb923c', 5, 'rect', 95);
          spawnFloatingText(state, targetPos.x, targetPos.y - 42, `-${facDmg}`, '#f87171', 0.92);
          cb?.onSfx?.('chop');

          if (fs.hp <= 0) {
            fs.hp = 0;
            fs.damaged = true;
            fs.repairPaid = {};
            state.screenShake = Math.max(state.screenShake, 6);
            spawnParticles(state, targetPos.x, targetPos.y - 14, '#475569', 14, 'smoke', 120);
            const evolvedName = getFacilityEvolvedShortName(targetFac, fs.eraTier);
            spawnFloatingText(
              state,
              targetPos.x,
              targetPos.y - 58,
              `💥 ${evolvedName} が壊された！修復しよう！`,
              '#fca5a5',
              1.15
            );
            cb?.onSfx?.('bonk');
            cb?.onSave?.(state);
            // Raider retreats after breaking one facility so one missed wave never wipes the entire town (Era Boss stays)
            if (!r.eraBossId) {
              r.fleeing = true;
            } else {
              r.targetFacilityId = null;
            }
          }
        }
      } else if (!r.eraBossId) {
        r.fleeing = true;
      }
    } else if (d > 1) {
      r.x += (dx / d) * moveSpeed * dt;
      r.y += (dy / d) * moveSpeed * dt;
      r.facing = dx >= 0 ? 1 : -1;
      r.walkPhase += dt * 10;
    }
  }
}

function damageRaider(
  state: GameState,
  raider: Raider,
  damage: number,
  sourceX: number,
  sourceY: number,
  cb?: SimCallbacks
): void {
  raider.hp -= damage;
  raider.hitFlash = 1;
  const ang = Math.atan2(raider.y - sourceY, raider.x - sourceX);
  const kb = raider.eraBossId ? 48 : raider.isBoss ? 140 : 240;
  raider.knockbackX = Math.cos(ang) * kb;
  raider.knockbackY = Math.sin(ang) * kb;

  spawnParticles(state, raider.x, raider.y - 16, '#fbbf24', 6, 'star', 130);
  spawnFloatingText(state, raider.x, raider.y - 36, `-${damage}`, '#fde047', 1.0);

  if (raider.hp <= 0) {
    const idx = state.raiders.indexOf(raider);
    if (idx >= 0) state.raiders.splice(idx, 1);

    if (raider.eraBossId) {
      onEraBossDefeated(state, raider, cb);
      return;
    }

    const def = ENEMIES[raider.archetype];
    const doc = computeDoctrineModifiers(state.empire);
    const isEra1 = state.hqLevel === 1;
    const enemyName = getEnemyDisplayName(raider.archetype, state.hqLevel);

    addEmpireScore(state.empire, 'combat', raider.isBoss ? 16 : 6);
    triggerFeverGain(state, raider.isBoss ? 32 : 15, cb);

    if (isEra1) {
      const dropItem = def.primitiveDropItem;
      const dropAmt = Math.max(1, Math.round(def.primitiveDropAmount * (doc.enemyDropMult > 1.5 ? 1.5 : 1)));
      state.pickups.push({
        id: state.nextEntityId++,
        type: dropItem,
        x: raider.x + 10,
        y: raider.y - 6,
        vx: (Math.random() - 0.5) * 80,
        vy: (Math.random() - 0.5) * 80,
        amount: dropAmt,
        life: 24,
      });
      const meatBonus = raider.isBoss ? 8 : 2;
      state.pickups.push({
        id: state.nextEntityId++,
        type: 'meat',
        x: raider.x - 10,
        y: raider.y + 4,
        vx: (Math.random() - 0.5) * 80,
        vy: (Math.random() - 0.5) * 80,
        amount: meatBonus,
        life: 24,
      });
      const woodPlunder = raider.isBoss ? 16 : 4;
      state.pickups.push({
        id: state.nextEntityId++,
        type: 'wood',
        x: raider.x,
        y: raider.y + 10,
        vx: (Math.random() - 0.5) * 70,
        vy: (Math.random() - 0.5) * 70,
        amount: woodPlunder,
        life: 24,
      });
      spawnCelebrationConfetti(state, raider.x, raider.y, raider.isBoss ? 28 : 14);
      spawnFloatingText(
        state,
        raider.x,
        raider.y - 46,
        `💥 ${enemyName} 撃破！ ${getItemDef(dropItem).icon}+${dropAmt} 🪵+${woodPlunder} 🍖+${meatBonus}`,
        '#4ade80',
        raider.isBoss ? 1.3 : 1.1
      );
    } else {
      const reward = Math.round((def.bountyCash + raider.stolenCash) * doc.enemyDropMult);
      state.pickups.push({
        id: state.nextEntityId++,
        type: 'cash',
        x: raider.x,
        y: raider.y,
        vx: (Math.random() - 0.5) * 90,
        vy: (Math.random() - 0.5) * 90,
        amount: reward,
        life: 24,
      });
      const dropAmt = Math.max(1, Math.round(def.dropAmount * (doc.enemyDropMult > 1.5 ? 1.5 : 1)));
      state.pickups.push({
        id: state.nextEntityId++,
        type: def.dropItem,
        x: raider.x + 14,
        y: raider.y - 8,
        vx: (Math.random() - 0.5) * 80,
        vy: (Math.random() - 0.5) * 80,
        amount: dropAmt,
        life: 24,
      });
      spawnCelebrationConfetti(state, raider.x, raider.y, raider.isBoss ? 28 : 14);
      spawnFloatingText(
        state,
        raider.x,
        raider.y - 46,
        raider.isBoss ? `💥 ${enemyName} 撃破！ +${state.hqLevel <= 3 ? '🪙' : '💵'}${reward}` : `💥 撃退！ +${state.hqLevel <= 3 ? '🪙' : '💵'}${reward}`,
        '#4ade80',
        raider.isBoss ? 1.3 : 1.1
      );
    }
  }
}

function updateProjectiles(state: GameState, dt: number, cb?: SimCallbacks): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    let hitRaider: Raider | null = null;
    for (const r of state.raiders) {
      const hitRadius = r.eraBossId ? 34 : 26;
      if (Math.hypot(r.x - pr.x, r.y - 12 - pr.y) < hitRadius) {
        hitRaider = r;
        break;
      }
    }

    if (hitRaider) {
      damageRaider(state, hitRaider, pr.damage, pr.x, pr.y, cb);
      if (pr.branch === 'frost' && (pr.splashRadius ?? 0) > 0) {
        const splashR = pr.splashRadius ?? 75;
        const slowDur = pr.slowDuration ?? 2.5;
        const slowRatio = pr.slowRatio ?? 0.4;
        if (state.raiders.includes(hitRaider)) {
          hitRaider.slowTimer = Math.max(hitRaider.slowTimer, slowDur);
          hitRaider.slowRatio = Math.max(hitRaider.slowRatio, slowRatio);
        }
        const splashTargets = [...state.raiders];
        for (const other of splashTargets) {
          if (other === hitRaider || !state.raiders.includes(other)) continue;
          if (Math.hypot(other.x - pr.x, other.y - pr.y) <= splashR) {
            other.slowTimer = Math.max(other.slowTimer, slowDur);
            other.slowRatio = Math.max(other.slowRatio, slowRatio);
            damageRaider(state, other, Math.max(2, Math.round(pr.damage * 0.5)), pr.x, pr.y, cb);
          }
        }
        spawnParticles(state, pr.x, pr.y - 10, '#7dd3fc', 10, 'star', 145);
      } else if (pr.branch === 'sniper') {
        spawnParticles(state, pr.x, pr.y - 12, '#f43f5e', 8, 'star', 165);
      }
    }

    if (hitRaider || pr.life <= 0) {
      state.projectiles.splice(i, 1);
    }
  }
}

function updatePickups(state: GameState, dt: number, cb?: SimCallbacks): void {
  // Era 2+ Signature Ability: Expanded Pickup Magnet (+50% radius)
  const magnetRadius = state.hqLevel >= 2 ? 185 : 120;
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    pk.life -= dt;
    pk.x += pk.vx * dt;
    pk.y += pk.vy * dt;
    pk.vx *= Math.pow(0.08, dt);
    pk.vy *= Math.pow(0.08, dt);

    const dx = state.player.x - pk.x;
    const dy = state.player.y - pk.y;
    const d = Math.hypot(dx, dy);
    if (d < magnetRadius) {
      pk.x += (dx / Math.max(1, d)) * 460 * dt;
      pk.y += (dy / Math.max(1, d)) * 460 * dt;
    }

    if (d < 30) {
      if (pk.type === 'cash') {
        state.inventory.cash += pk.amount;
        state.totalCashEarned += pk.amount;
        cb?.onSfx?.('cash');
        spawnFloatingText(state, pk.x, pk.y - 20, `+${state.hqLevel <= 3 ? '🪙' : '💵'}${pk.amount}`, '#4ade80', 1.05);
      } else {
        addDirectToInventory(state.player.carriedStack, state.inventory, pk.type, pk.amount);
        cb?.onSfx?.('chop');
        spawnFloatingText(
          state,
          pk.x,
          pk.y - 20,
          `+${getItemDef(pk.type).icon}${pk.amount}`,
          '#fde68a',
          1.0
        );
      }
      state.pickups.splice(i, 1);
      continue;
    }

    if (pk.life <= 0) {
      state.pickups.splice(i, 1);
    }
  }
}

function updateFlyingItems(state: GameState, dt: number): void {
  for (let i = state.flyingItems.length - 1; i >= 0; i--) {
    const f = state.flyingItems[i];
    f.t += dt / f.duration;
    if (f.t >= 1) state.flyingItems.splice(i, 1);
  }
}

function updateParticlesAndTexts(state: GameState, dt: number): void {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    pt.vz -= pt.gravity * dt;
    if (pt.z < 0 && pt.gravity > 0) {
      pt.z = 0;
      pt.vz *= -0.35;
      pt.vx *= 0.6;
      pt.vy *= 0.6;
    }
    if (pt.life >= pt.maxLife) state.particles.splice(i, 1);
  }

  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.life += dt;
    ft.y -= 34 * dt;
    if (ft.life >= ft.maxLife) state.floatingTexts.splice(i, 1);
  }
}
