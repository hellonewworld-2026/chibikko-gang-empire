import type { SpriteAssetManager } from '../core/assets';
import { DOCTRINES } from '../data/doctrines';
import { getItemDef, type ItemCostMap, type ItemId } from '../data/items';
import { getStage1HqDef } from '../data/stages/stage1_snowlot';
import type { FacilityDef } from '../data/stages/types';
import {
  getPlayerToolTier,
  getRemainingCost,
  isHqUpgradeReadyToShow,
} from '../sim/state';
import type {
  FacilityState,
  GameState,
  ObstacleState,
  ResourceNodeState,
  RivalCampState,
} from '../sim/types';
import { drawItemIconWorld } from './characters';
import { drawManagedSprite, roundRectPath } from './spriteRenderer';

function computeCostProgress(cost: Readonly<ItemCostMap>, paid: Readonly<Partial<Record<ItemId, number>>>): number {
  let total = 0;
  let done = 0;
  for (const [k, req] of Object.entries(cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    total += req;
    done += Math.min(req, paid[k as ItemId] ?? 0);
  }
  return total > 0 ? done / total : 1;
}

export function drawConstructionPads(
  ctx: CanvasRenderingContext2D,
  state: Readonly<GameState>
): void {
  const pulse = 1 + Math.sin(state.time * 4.5) * 0.04;

  // Unlocked unbuilt facility pads
  for (const def of state.stage.facilities) {
    const fs = state.facilities[def.id];
    if (fs.built || def.unlockHqLevel > state.hqLevel) continue;
    const rem = getRemainingCost(def.cost, fs.paid);
    const progress = computeCostProgress(def.cost, fs.paid);
    drawSinglePad(ctx, def.padX, def.padY, def.shortName, rem, progress, pulse, def.color, false);
  }

  // HQ Era Upgrade Pad
  if (isHqUpgradeReadyToShow(state)) {
    const hqDef = getStage1HqDef(state.hqLevel);
    const nextDef = getStage1HqDef((state.hqLevel + 1) as typeof state.hqLevel);
    const rem = getRemainingCost(hqDef.upgradeCost, state.hqPaid);
    const progress = computeCostProgress(hqDef.upgradeCost, state.hqPaid);
    drawSinglePad(
      ctx,
      state.stage.hqPadX,
      state.stage.hqPadY,
      `👑 Era ${nextDef.level} ${nextDef.eraName}`,
      rem,
      progress,
      pulse,
      '#eab308',
      true
    );
  }
}

function drawSinglePad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  rem: Partial<Record<ItemId, number>>,
  progress: number,
  pulse: number,
  accent: string,
  isHq: boolean
): void {
  const r = (isHq ? 44 : 36) * pulse;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = isHq ? 'rgba(254, 240, 138, 0.30)' : 'rgba(255, 255, 255, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isHq ? '#f59e0b' : accent;
  ctx.lineWidth = 3.5;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.65, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (progress > 0) {
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r + 3, (r + 3) * 0.65, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.stroke();
  }

  const parts: string[] = [];
  for (const itemId of ['wood', 'scrap', 'ice', 'cash'] as const) {
    const need = rem[itemId];
    if (need && need > 0) {
      parts.push(`${getItemDef(itemId).icon}${need}`);
    }
  }
  const costText = parts.join(' ');

  const cardW = Math.max(96, Math.max(label.length * 10, costText.length * 9) + 18);
  ctx.fillStyle = isHq ? 'rgba(30, 27, 75, 0.88)' : 'rgba(15, 23, 42, 0.84)';
  ctx.strokeStyle = isHq ? '#facc15' : '#ffffff';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -cardW / 2, -26, cardW, 38, 10);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 11px "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = isHq ? '#fef08a' : '#f8fafc';
  ctx.fillText(label, 0, -11);

  ctx.font = '900 12px "Noto Sans JP", system-ui, sans-serif';
  ctx.fillStyle = '#4ade80';
  ctx.fillText(costText || '完成！', 0, 5);

  ctx.restore();
}

export function drawHq(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  state: Readonly<GameState>
): void {
  const { hqX, hqY } = state.stage;
  const hqDef = getStage1HqDef(state.hqLevel);
  const pop = 1 + Math.sin(state.hqPopAnim * Math.PI) * 0.16;
  const domPath = state.empire.dominantPath;
  const domDef = domPath ? DOCTRINES[domPath] : null;

  ctx.save();
  ctx.translate(hqX, hqY);
  ctx.scale(pop, pop);

  // Empire Doctrine themed ground emblem ring
  if (domDef) {
    const pulse = 1 + Math.sin(state.time * 3.5) * 0.04;
    ctx.strokeStyle = domDef.themeColor;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.ellipse(0, 18, 92 * pulse, 52 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 74, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw Nano-Banana 6-Era miniature diorama sprite!
  const drew = drawManagedSprite(ctx, assets, hqDef.spriteId, {
    x: 0,
    y: 22,
    scale: 1,
  });

  if (!drew) {
    ctx.fillStyle = hqDef.wallColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    roundRectPath(ctx, -50, -60, 100, 76, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hqDef.roofColor;
    roundRectPath(ctx, -58, -76, 116, 26, 8);
    ctx.fill();
    ctx.stroke();
  }

  // 5-Path Empire Flanking Decorations around HQ!
  if (domDef) {
    const drewDecorL = drawManagedSprite(ctx, assets, domDef.spriteId, { x: -88, y: 12, scale: 0.72 });
    const drewDecorR = drawManagedSprite(ctx, assets, domDef.spriteId, { x: 88, y: 12, scale: 0.72 });
    if (!drewDecorL || !drewDecorR) {
      for (const side of [-1, 1] as const) {
        const dx = side * 84;
        ctx.save();
        ctx.translate(dx, 10);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-3, -44, 6, 44);
        ctx.fillStyle = domDef.themeColor;
        ctx.strokeStyle = domDef.accentColor;
        ctx.lineWidth = 2;
        if (domPath === 'commerce') {
          roundRectPath(ctx, -18, -56, 36, 22, 6);
          ctx.fill();
          ctx.stroke();
        } else if (domPath === 'combat') {
          ctx.beginPath();
          ctx.moveTo(0, -52);
          ctx.lineTo(side * 28, -42);
          ctx.lineTo(0, -30);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (domPath === 'industry') {
          roundRectPath(ctx, -10, -52, 20, 34, 4);
          ctx.fill();
          ctx.stroke();
        } else if (domPath === 'science') {
          ctx.beginPath();
          ctx.arc(0, -44, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // culture: glowing lantern/statue orb
          ctx.beginPath();
          ctx.arc(0, -44, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(domDef.icon, 0, -39);
        ctx.restore();
      }
    }
  }

  // Era badge floating above HQ
  const badgeY = state.hqLevel >= 6 ? -168 : -118;
  const tagText = `Era ${hqDef.level}: ${hqDef.eraName}`;
  ctx.font = '900 12px "Noto Sans JP", system-ui, sans-serif';
  const tw = Math.max(120, ctx.measureText(tagText).width + 22);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.strokeStyle = domDef ? domDef.accentColor : '#facc15';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, -tw / 2, badgeY, tw, 22, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.fillText(tagText, 0, badgeY + 15);

  ctx.restore();
}

export function drawFacilityBuilding(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  def: Readonly<FacilityDef>,
  fs: Readonly<FacilityState>,
  time: number
): void {
  const pop = 1 + Math.sin(fs.buildPopAnim * Math.PI) * 0.22;

  ctx.save();
  ctx.translate(def.x, def.y);
  ctx.scale(pop, pop);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 46, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  const drew = drawManagedSprite(ctx, assets, def.spriteId, {
    x: 0,
    y: 16,
    hitFlash: fs.flashTimer > 0.4,
  });

  if (!drew) {
    // Stylized 2.5D miniature fallback per facility kind
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;

    if (def.kind === 'turret') {
      // Watchtower + rotating barrel
      ctx.fillStyle = '#78350f';
      roundRectPath(ctx, -20, -34, 40, 44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, -34, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(0, -34);
      ctx.rotate(fs.turretAngle);
      ctx.fillStyle = def.accent;
      roundRectPath(ctx, 0, -5, 26, 10, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      // Base body
      ctx.fillStyle = '#f8fafc';
      roundRectPath(ctx, -36, -42, 72, 54, 10);
      ctx.fill();
      ctx.stroke();
      // Roof / Awning
      ctx.fillStyle = def.color;
      roundRectPath(ctx, -42, -56, 84, 24, 9);
      ctx.fill();
      ctx.stroke();
      // Glowing shop window
      ctx.fillStyle = fs.flashTimer > 0 ? '#fef08a' : '#fde047';
      roundRectPath(ctx, -24, -26, 24, 18, 4);
      ctx.fill();
      ctx.stroke();
      // Door
      ctx.fillStyle = def.accent;
      roundRectPath(ctx, 6, -24, 18, 34, 4);
      ctx.fill();
      ctx.stroke();
      // Subtle animated roof puff / shine
      if (def.kind === 'vault' || def.kind === 'shop') {
        const bob = Math.sin(time * 4 + def.x) * 2.5;
        ctx.font = '700 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(def.kind === 'vault' ? '👑' : '✨', 0, -64 + bob);
      }
    }
  }

  // Facility name label
  ctx.font = '800 10.5px "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const tw = Math.max(72, ctx.measureText(def.shortName).width + 14);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  roundRectPath(ctx, -tw / 2, 18, tw, 17, 6);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(def.shortName, 0, 30);

  ctx.restore();
}

export function drawFacilityPile(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  fs: Readonly<FacilityState>,
  time: number
): void {
  ctx.save();
  ctx.translate(fs.cashPileX, fs.cashPileY);
  const bob = Math.sin(time * 5) * 2;

  if (fs.pendingCash >= 1) {
    const stacks = Math.min(8, Math.max(1, Math.ceil(fs.pendingCash / 12)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'cash', (i % 2) * 8 - 4, -i * 4 + bob, 1.0);
    }
    ctx.font = '900 11px "Noto Sans JP", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    const lbl = `💵${Math.floor(fs.pendingCash)}`;
    ctx.strokeText(lbl, 0, -stacks * 4 - 8);
    ctx.fillStyle = '#4ade80';
    ctx.fillText(lbl, 0, -stacks * 4 - 8);
  }

  if (fs.pendingWood >= 1) {
    const stacks = Math.min(6, Math.max(1, Math.ceil(fs.pendingWood / 3)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'wood', 0, -i * 4.5 + bob, 1.0);
    }
  }

  ctx.restore();
}

export function drawResourceNode(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  node: Readonly<ResourceNodeState>,
  state: Readonly<GameState>
): void {
  const prof = state.stage.nodeProfiles[node.kind];
  const playerTier = getPlayerToolTier(state);
  const locked = playerTier < node.requiredTier;

  ctx.save();
  ctx.translate(node.x, node.y);

  // Respawning stump + slow respawn progress ring
  if (node.respawnTimer > 0) {
    const ratio = 1 - node.respawnTimer / Math.max(1, node.maxRespawn);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.font = '800 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.fillText(`${Math.ceil(node.respawnTimer)}s`, 0, 3);
    ctx.restore();
    return;
  }

  const shakeX = node.hitShake > 0 ? Math.sin(state.time * 55) * node.hitShake * 4 : 0;
  ctx.translate(shakeX, 0);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 8, prof.radius * 0.9, prof.radius * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();

  const drew = drawManagedSprite(ctx, assets, prof.spriteId, {
    x: 0,
    y: 8,
    alpha: locked ? 0.85 : 1,
  });

  if (!drew) {
    ctx.fillStyle = prof.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    const r = prof.radius;
    roundRectPath(ctx, -r * 0.85, -r * 1.15, r * 1.7, r * 1.3, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    roundRectPath(ctx, -r * 0.72, -r * 1.02, r * 1.44, r * 0.35, 4);
    ctx.fill();
  }

  // Damage bar when partially harvested
  if (node.hp < node.maxHp) {
    const bw = 38;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    roundRectPath(ctx, -bw / 2, -prof.radius - 20, bw, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-bw / 2 + 1, -prof.radius - 19, (bw - 2) * (node.hp / node.maxHp), 4);
  }

  // Tool Tier Lock badge
  if (locked) {
    const pulse = node.lockedWarnTimer > 0 ? 1.14 : 1;
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(127, 29, 29, 0.88)';
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, -24, -prof.radius - 26, 48, 17, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef2f2';
    ctx.fillText(`🔒 T${node.requiredTier}`, 0, -prof.radius - 14);
    ctx.restore();
  }

  ctx.restore();
}

export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  obs: Readonly<ObstacleState>,
  state: Readonly<GameState>
): void {
  if (obs.cleared) return;
  const prof = state.stage.obstacleProfiles[obs.kind];
  const locked = getPlayerToolTier(state) < obs.requiredTier;
  const hpRatio = Math.max(0.25, obs.hp / obs.maxHp);
  const shakeX = obs.hitShake > 0 ? Math.sin(state.time * 55) * obs.hitShake * 5 : 0;

  ctx.save();
  ctx.translate(obs.x + shakeX, obs.y);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.20)';
  ctx.beginPath();
  ctx.ellipse(0, 10, obs.radius * 0.95, obs.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const scale = 0.72 + hpRatio * 0.28;
  const drew = drawManagedSprite(ctx, assets, prof.spriteId, {
    x: 0,
    y: 12,
    scale,
  });

  if (!drew) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = prof.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    if (obs.kind === 'snow_pile') {
      ctx.beginPath();
      ctx.ellipse(0, 0, obs.radius * 0.95, obs.radius * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-8, -10, obs.radius * 0.55, obs.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'rubble') {
      roundRectPath(ctx, -obs.radius * 0.85, -obs.radius * 0.65, obs.radius * 1.7, obs.radius * 1.15, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-obs.radius * 0.6, -12, obs.radius * 1.2, 8);
    } else {
      // ice_wall crystals
      ctx.beginPath();
      ctx.moveTo(-obs.radius * 0.85, 8);
      ctx.lineTo(-obs.radius * 0.4, -obs.radius * 0.95);
      ctx.lineTo(0, -obs.radius * 0.35);
      ctx.lineTo(obs.radius * 0.3, -obs.radius * 1.05);
      ctx.lineTo(obs.radius * 0.85, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Name / HP / Lock badge
  if (obs.hp < obs.maxHp) {
    const bw = 54;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    roundRectPath(ctx, -bw / 2, -obs.radius - 16, bw, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-bw / 2 + 1, -obs.radius - 15, (bw - 2) * (obs.hp / obs.maxHp), 6);
  } else if (locked) {
    ctx.fillStyle = 'rgba(127, 29, 29, 0.88)';
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, -28, -obs.radius - 18, 56, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef2f2';
    ctx.fillText(`🔒 T${obs.requiredTier}`, 0, -obs.radius - 5);
  } else {
    ctx.font = '800 10px "Noto Sans JP", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRectPath(ctx, -34, -obs.radius - 16, 68, 16, 5);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(`⛏️ ${prof.name}`, 0, -obs.radius - 4);
  }

  ctx.restore();
}

export function drawRivalCamp(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  camp: Readonly<RivalCampState>,
  state: Readonly<GameState>
): void {
  const def = state.stage.rivalCamps.find((c) => c.id === camp.id);
  if (!def) return;

  ctx.save();
  ctx.translate(camp.x, camp.y);

  // Subtle territory danger ring
  ctx.strokeStyle = camp.cleared ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, def.aggroRadius * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const drew = drawManagedSprite(ctx, assets, def.spriteId, {
    x: 0,
    y: 12,
    alpha: camp.cleared ? 0.45 : 1,
  });

  if (!drew) {
    ctx.globalAlpha = camp.cleared ? 0.45 : 1;
    ctx.fillStyle = '#581c87';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-36, 12);
    ctx.lineTo(0, -44);
    ctx.lineTo(36, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.font = '800 10px "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const lbl = camp.cleared ? `✅ 制圧済み (${Math.ceil(camp.respawnTimer)}s)` : `⚠️ Zone${def.zone} ${def.name}`;
  const tw = Math.max(96, ctx.measureText(lbl).width + 14);
  ctx.fillStyle = camp.cleared ? 'rgba(20, 83, 45, 0.84)' : 'rgba(127, 29, 29, 0.85)';
  roundRectPath(ctx, -tw / 2, 16, tw, 18, 6);
  ctx.fill();
  ctx.fillStyle = '#fef2f2';
  ctx.fillText(lbl, 0, 29);

  ctx.restore();
}

export function drawEnvSnowPine(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  x: number,
  y: number,
  scale = 1
): void {
  if (drawManagedSprite(ctx, assets, 'env_snow_pine', { x, y, scale })) {
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 22, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-5, -10, 10, 16);
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.lineTo(0, -48);
  ctx.lineTo(24, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(-12, -30);
  ctx.lineTo(0, -48);
  ctx.lineTo(12, -30);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
