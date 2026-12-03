import { ENEMIES } from '../data/characters';
import { getEraBossById, getEraBossForEra, type EraBossDef } from '../data/eraBosses';
import type { CarryItemId } from '../data/items';
import { getStage1HqDef } from '../data/stages/stage1_snowlot';
import { addEmpireScore } from './empire';
import { spawnCelebrationConfetti, spawnFloatingText, spawnParticles } from './effects';
import { applyDamageToPlayer } from './survival';
import type { GameState, Raider, SimCallbacks } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function completeEraAdvancement(state: GameState, cb?: SimCallbacks): void {
  const stage = state.stage;
  state.hqPaid = {};
  state.hqPopAnim = 1;
  state.groundCacheDirty = true;
  cb?.onSfx?.('rankUp');
  state.screenShake = Math.max(state.screenShake, 10);
  spawnCelebrationConfetti(state, stage.hqX, stage.hqY - 20, 56);

  if (state.hqLevel >= stage.hqEras.length) {
    spawnFloatingText(
      state,
      stage.hqX,
      stage.hqY - 82,
      '👑 ネオ帝国王冠モニュメント完成！全6時代完全制覇！',
      '#fde047',
      1.45
    );
    if (!state.victoryShown) {
      state.victoryShown = true;
      cb?.onSave?.(state);
      cb?.onVictory?.(state);
    }
    return;
  }

  state.hqLevel = Math.min(6, state.hqLevel + 1) as typeof state.hqLevel;
  const newDef = getStage1HqDef(state.hqLevel);
  spawnFloatingText(
    state,
    stage.hqX,
    stage.hqY - 82,
    newDef.eraHeadline ?? `👑 Era ${newDef.level}「${newDef.eraName}」突入！`,
    '#fde047',
    1.42
  );
  if (newDef.eraCapabilitySummary) {
    spawnFloatingText(
      state,
      stage.hqX,
      stage.hqY - 52,
      `✨ 解禁: ${newDef.eraCapabilitySummary}`,
      '#7dd3fc',
      1.08
    );
  }

  if (
    newDef.triggersDoctrineTier &&
    !state.empire.chosenPerks.some((perk) => perk.tier === newDef.triggersDoctrineTier)
  ) {
    state.empire.pendingDoctrineTier = newDef.triggersDoctrineTier;
    cb?.onDoctrinePrompt?.(newDef.triggersDoctrineTier, state);
  }

  cb?.onSave?.(state);
}

/**
 * Invoked when HQ upgrade delivery completes.
 * Era 1 advances directly to Era 2; Era 2..6 summon that era's climax Era Boss first!
 */
export function triggerEraBossOrAdvance(state: GameState, cb?: SimCallbacks): void {
  const bossDef = getEraBossForEra(state.hqLevel);
  if (!bossDef) {
    completeEraAdvancement(state, cb);
    return;
  }

  if (state.eraBoss.phase === 'warning' || state.eraBoss.phase === 'active') {
    return;
  }

  state.hqPaid = {};
  state.eraBoss = {
    phase: 'warning',
    era: state.hqLevel,
    bossId: bossDef.id,
    warningTimer: 10.0,
    approachAngle: (state.raidApproachAngle + 1.15) % (Math.PI * 2),
    bossEntityId: null,
    maxHp: bossDef.hp,
    hp: bossDef.hp,
  };
  state.screenShake = Math.max(state.screenShake, 8);
  cb?.onSfx?.('raidAlert');
  spawnFloatingText(state, state.stage.hqX, state.stage.hqY - 76, bossDef.warningTextJa, '#fca5a5', 1.32);
  cb?.onSave?.(state);
}

export function retryRetreatedEraBoss(state: GameState, cb?: SimCallbacks): boolean {
  if (state.eraBoss.phase !== 'retreated') return false;
  const bossDef = getEraBossForEra(state.hqLevel);
  if (!bossDef) return false;

  state.eraBoss = {
    phase: 'warning',
    era: state.hqLevel,
    bossId: bossDef.id,
    warningTimer: 3.0,
    approachAngle: (state.raidApproachAngle + 0.85) % (Math.PI * 2),
    bossEntityId: null,
    maxHp: bossDef.hp,
    hp: bossDef.hp,
  };
  cb?.onSfx?.('raidAlert');
  spawnFloatingText(
    state,
    state.stage.hqX,
    state.stage.hqY - 70,
    `⚔️ ${bossDef.nameJa} へ再挑戦！`,
    '#fde047',
    1.25
  );
  cb?.onSave?.(state);
  return true;
}

function buildEraBossRaider(state: GameState, def: EraBossDef, bx: number, by: number): Raider {
  const initFacing = bx < state.stage.hqX ? 1 : -1;
  return {
    id: state.nextEntityId++,
    archetype: 'rival_boss',
    campId: null,
    homeX: bx,
    homeY: by,
    x: bx,
    y: by,
    vx: 0,
    vy: 0,
    hp: def.hp,
    maxHp: def.hp,
    attackDamage: def.attackDamage,
    attackRange: def.attackRange,
    attackInterval: def.attackInterval,
    speed: def.speed,
    facing: initFacing,
    facingVisual: initFacing,
    moveAngle: Math.atan2(state.stage.hqY - by, state.stage.hqX - bx),
    walkPhase: 0,
    hitFlash: 0,
    knockbackX: 0,
    knockbackY: 0,
    attackCooldown: 0.5,
    stolenCash: 0,
    targetFacilityId: null,
    fleeing: false,
    hatColor: def.telegraphColor,
    isBoss: true,
    eraBossId: def.id,
    slowTimer: 0,
    slowRatio: 0,
    abilityCooldown: def.telegraphCooldownSec * 0.65,
    telegraphTimer: 0,
    telegraphMax: 0,
    telegraphX: bx,
    telegraphY: by,
    telegraphRadius: def.telegraphRadius,
    phase2Triggered: false,
  };
}

function buildEscortRaider(state: GameState, def: EraBossDef, ex: number, ey: number): Raider {
  const eDef = ENEMIES[def.escortArchetype];
  const scale = 0.95 + (def.targetEra - 2) * 0.35;
  const hp = Math.round(eDef.baseHp * scale);
  const initFacing = ex < state.stage.hqX ? 1 : -1;
  return {
    id: state.nextEntityId++,
    archetype: def.escortArchetype,
    campId: null,
    homeX: ex,
    homeY: ey,
    x: ex,
    y: ey,
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    attackDamage: Math.round(eDef.baseAttack * scale),
    attackRange: eDef.attackRange,
    attackInterval: eDef.attackCooldown,
    speed: eDef.speed,
    facing: initFacing,
    facingVisual: initFacing,
    moveAngle: Math.atan2(state.stage.hqY - ey, state.stage.hqX - ex),
    walkPhase: Math.random() * 6,
    hitFlash: 0,
    knockbackX: 0,
    knockbackY: 0,
    attackCooldown: 0.4,
    stolenCash: 0,
    targetFacilityId: null,
    fleeing: false,
    hatColor: eDef.hatColor,
    isBoss: false,
    isEraBossEscort: true,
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

export function spawnActiveEraBoss(state: GameState, def: EraBossDef, cb?: SimCallbacks): void {
  const stage = state.stage;
  const ang = state.eraBoss.approachAngle;
  const dist = Math.min(stage.worldWidth * 0.36, 560);
  const bx = clamp(stage.hqX + Math.cos(ang) * dist, 160, stage.worldWidth - 160);
  const by = clamp(stage.hqY + Math.sin(ang) * dist, 160, stage.worldHeight - 160);

  const boss = buildEraBossRaider(state, def, bx, by);
  state.raiders.push(boss);

  for (let i = 0; i < def.escortCount; i++) {
    const spread = ((i - (def.escortCount - 1) * 0.5) * 0.35);
    const ea = ang + spread;
    const ex = clamp(bx + Math.cos(ea + Math.PI * 0.5) * 58, 140, stage.worldWidth - 140);
    const ey = clamp(by + Math.sin(ea + Math.PI * 0.5) * 58, 140, stage.worldHeight - 140);
    state.raiders.push(buildEscortRaider(state, def, ex, ey));
  }

  state.eraBoss.phase = 'active';
  state.eraBoss.bossId = def.id;
  state.eraBoss.bossEntityId = boss.id;
  state.eraBoss.hp = boss.hp;
  state.eraBoss.maxHp = boss.maxHp;
  state.eraBoss.warningTimer = 0;

  state.screenShake = Math.max(state.screenShake, 10);
  cb?.onSfx?.('raidAlert');
  spawnParticles(state, bx, by - 12, def.telegraphColor, 18, 'star', 160);
  spawnFloatingText(state, bx, by - 64, `🚨 ${def.nameJa} 出現！`, '#fde047', 1.35);
}

export function updateEraBoss(state: GameState, dt: number, cb?: SimCallbacks): void {
  if (state.eraBoss.phase === 'idle' || state.eraBoss.phase === 'retreated') return;

  if (state.eraBoss.phase === 'warning') {
    state.eraBoss.warningTimer = Math.max(0, state.eraBoss.warningTimer - dt);
    if (state.eraBoss.warningTimer <= 0) {
      const def =
        (state.eraBoss.bossId ? getEraBossById(state.eraBoss.bossId) : null) ??
        getEraBossForEra(state.hqLevel);
      if (def) {
        spawnActiveEraBoss(state, def, cb);
      } else {
        state.eraBoss.phase = 'idle';
      }
    }
    return;
  }

  const boss =
    state.raiders.find((r) => r.id === state.eraBoss.bossEntityId) ??
    state.raiders.find((r) => Boolean(r.eraBossId));

  if (!boss || !boss.eraBossId) {
    state.eraBoss.hp = 0;
    return;
  }

  state.eraBoss.bossEntityId = boss.id;
  state.eraBoss.hp = Math.max(0, Math.round(boss.hp));
  state.eraBoss.maxHp = Math.max(1, Math.round(boss.maxHp));

  const def = getEraBossById(boss.eraBossId);

  // Era 6 Neo-Titan Phase 2 enrage at <= 50% HP
  if (boss.eraBossId === 'era_boss_6' && !boss.phase2Triggered && boss.hp <= boss.maxHp * 0.5) {
    boss.phase2Triggered = true;
    boss.speed = Math.round(boss.speed * 1.18);
    boss.abilityCooldown = Math.min(boss.abilityCooldown, 0.7);
    spawnParticles(state, boss.x, boss.y - 20, '#f43f5e', 20, 'star', 175);
    spawnFloatingText(
      state,
      boss.x,
      boss.y - 74,
      '⚡ ネオ・タイタン 暴走フェーズ2！',
      '#fda4af',
      1.32
    );
  }

  const inPhase2 = Boolean(boss.phase2Triggered);
  if (boss.telegraphTimer > 0) {
    boss.telegraphTimer -= dt;
    if (boss.telegraphTimer <= 0) {
      boss.telegraphTimer = 0;
      const distPlayer = Math.hypot(state.player.x - boss.telegraphX, state.player.y - boss.telegraphY);
      const rawAoEDmg = Math.round(def.telegraphDamage * (inPhase2 ? 1.2 : 1));
      spawnParticles(state, boss.telegraphX, boss.telegraphY - 8, def.telegraphColor, 20, 'star', 190);
      state.screenShake = Math.max(state.screenShake, 9);
      cb?.onSfx?.('bonk');
      if (distPlayer <= boss.telegraphRadius) {
        const dmg = applyDamageToPlayer(state, rawAoEDmg);
        const ka = Math.atan2(state.player.y - boss.telegraphY, state.player.x - boss.telegraphX);
        state.player.x = clamp(state.player.x + Math.cos(ka) * 42, 80, state.stage.worldWidth - 80);
        state.player.y = clamp(state.player.y + Math.sin(ka) * 42, 80, state.stage.worldHeight - 80);
        if (dmg > 0) {
          spawnFloatingText(
            state,
            state.player.x,
            state.player.y - 54,
            `💥 ${def.abilityLabelJa} -${dmg}`,
            '#fda4af',
            1.15
          );
        }
      }
    }
    return;
  }

  boss.abilityCooldown -= dt;
  if (boss.abilityCooldown <= 0) {
    const distToPlayer = Math.hypot(state.player.x - boss.x, state.player.y - boss.y);
    if (distToPlayer < 290) {
      const charge = inPhase2 ? def.telegraphChargeSec * 0.8 : def.telegraphChargeSec;
      boss.telegraphTimer = charge;
      boss.telegraphMax = charge;
      boss.telegraphX = state.player.x;
      boss.telegraphY = state.player.y;
      boss.telegraphRadius = inPhase2 ? Math.round(def.telegraphRadius * 1.12) : def.telegraphRadius;
      boss.abilityCooldown = inPhase2 ? def.telegraphCooldownSec * 0.72 : def.telegraphCooldownSec;
      spawnFloatingText(state, boss.x, boss.y - 68, `💢 ${def.abilityLabelJa} 予兆！`, '#fde047', 1.15);
    } else {
      boss.abilityCooldown = 0.8;
    }
  }
}

export function onEraBossDefeated(state: GameState, bossRaider: Raider, cb?: SimCallbacks): void {
  if (!bossRaider.eraBossId) return;
  const def = getEraBossById(bossRaider.eraBossId);

  for (const r of state.raiders) {
    if (r.isEraBossEscort) {
      r.fleeing = true;
    }
  }

  if (def.rewardCash > 0) {
    state.inventory.cash += def.rewardCash;
    state.totalCashEarned += def.rewardCash;
  }
  for (const [k, amt] of Object.entries(def.rewardItems)) {
    if (typeof amt === 'number' && amt > 0) {
      state.inventory[k as CarryItemId] += amt;
    }
  }

  addEmpireScore(state.empire, 'combat', 40);

  state.eraBoss = {
    phase: 'idle',
    era: state.hqLevel,
    bossId: null,
    warningTimer: 0,
    approachAngle: state.eraBoss.approachAngle,
    bossEntityId: null,
    maxHp: 0,
    hp: 0,
  };

  spawnFloatingText(
    state,
    bossRaider.x,
    bossRaider.y - 62,
    `🏆 ${def.nameJa} 撃破！ +${state.hqLevel <= 3 ? '🪙' : '💵'}${def.rewardCash}`,
    '#fde047',
    1.35
  );

  completeEraAdvancement(state, cb);
}

export function onPlayerFaintDuringEraBoss(state: GameState, cb?: SimCallbacks): void {
  if (state.eraBoss.phase !== 'active' && state.eraBoss.phase !== 'warning') return;
  state.raiders = state.raiders.filter((r) => !r.eraBossId && !r.isEraBossEscort);
  state.eraBoss.phase = 'retreated';
  state.eraBoss.bossEntityId = null;
  state.eraBoss.warningTimer = 0;

  spawnFloatingText(
    state,
    state.stage.playerSpawnX,
    state.stage.playerSpawnY - 64,
    '⚠️ 時代ボスが一時撤退！資材損失なし — HQパッドから再挑戦！',
    '#fde047',
    1.22
  );
  cb?.onSave?.(state);
}
