import type { SpriteAssetManager } from '../core/assets';
import {
  ALLIES,
  ENEMIES,
  getBossStageDef,
  MOBS,
} from '../data/characters';
import { getEraBossById } from '../data/eraBosses';
import { ITEMS, type CarryItemId, type ItemId } from '../data/items';
import type { Customer, GameState, Henchman, Raider } from '../sim/types';
import {
  drawAnimatedCharacterSprite,
  drawManagedSprite,
  roundRectPath,
} from './spriteRenderer';

export function drawItemIconWorld(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  item: ItemId,
  x: number,
  y: number,
  scale = 1,
  hqLevel = 1
): void {
  const def = ITEMS[item];
  const spriteId =
    item === 'cash' && hqLevel <= 3 ? 'item_coin' : def.spriteId;
  if (drawManagedSprite(ctx, assets, spriteId, { x, y, scale: scale * 0.86 })) {
    return;
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * 0.85, scale * 0.85);

  if (item === 'stone') {
    ctx.fillStyle = '#9ca3af';
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 6.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.ellipse(-2.5, -2, 3.5, 2, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'meat') {
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef2f2';
    ctx.beginPath();
    ctx.arc(-4, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'fur') {
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -9, -5.5, 18, 11, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-5, -2.5, 10, 5);
  } else if (item === 'wood') {
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -10, -4, 20, 8, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-7, -2, 14, 2);
  } else if (item === 'scrap') {
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -9, -5, 18, 10, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'ice') {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -8, -6, 16, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(-5, -4, 6, 4);
  } else {
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -9, -5, 18, 10, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-2.5, -5, 5, 10);
  }
  ctx.restore();
}

function drawCarriedStack(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  stack: readonly CarryItemId[],
  baseX: number,
  swayX: number,
  swayY: number,
  hop: number
): void {
  const visCount = Math.min(18, stack.length);
  for (let i = 0; i < visCount; i++) {
    const item = stack[i];
    const swayMult = (i + 1) * 0.45;
    const sx = baseX + swayX * swayMult;
    const sy = -11 - i * 3.4 + swayY * swayMult * 0.3 - hop * 0.45;
    drawItemIconWorld(ctx, assets, item, sx, sy, 0.78);
  }
}

export function drawPlayerBoss(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  state: Readonly<GameState>
): void {
  const p = state.player;
  const bossDef = getBossStageDef(state.hqLevel);
  const speedMag = Math.hypot(p.vx, p.vy);
  const moveRatio = Math.min(1, speedMag / 160);
  const hop = moveRatio > 0.05 ? Math.abs(Math.sin(p.walkPhase)) * 3.6 * moveRatio : 0;
  const isFever = state.fever.activeTimer > 0;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Boss Time fiery golden aura
  if (isFever) {
    const pulse = 1 + Math.sin(state.time * 16) * 0.12;
    const auraGrad = ctx.createRadialGradient(0, -8, 4, 0, -8, 30 * pulse);
    auraGrad.addColorStop(0, 'rgba(250, 204, 21, 0.65)');
    auraGrad.addColorStop(0.6, 'rgba(249, 115, 22, 0.32)');
    auraGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, -8, 30 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp golden player indicator ring (Gold = You, Cyan = Allies, Crimson = Enemies)
  ctx.fillStyle = isFever ? 'rgba(251, 146, 60, 0.22)' : 'rgba(250, 204, 21, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 15.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isFever
    ? 'rgba(251, 146, 60, 0.98)'
    : 'rgba(250, 204, 21, 0.92)';
  ctx.lineWidth = isFever ? 2.6 : 2.1;
  ctx.beginPath();
  ctx.ellipse(0, 3, 15.5, 7, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Dynamic ground shadow (shrinks slightly as character hops)
  const shScale = 1 - hop * 0.035;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 12.5 * shScale, 5.2 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Multi-resource physical backpack stack behind boss
  drawCarriedStack(ctx, assets, p.carriedStack, -p.facingVisual * 12, p.stackSwayX, p.stackSwayY, hop);

  const shiverX = p.warmth < 25 ? Math.sin(state.time * 42) * 1.4 : 0;

  // Prefer 3D multi-direction sheet or smooth 2.5D animated PVC figurine sprite
  const drewSprite = drawAnimatedCharacterSprite(ctx, assets, bossDef.spriteId, {
    x: shiverX,
    y: 2,
    facingVisual: p.facingVisual,
    moveAngle: p.moveAngle,
    walkPhase: p.walkPhase,
    moveRatio,
    swingAnim: p.swingAnim,
    scale: isFever ? 1.07 : 1.0,
    hitFlash: p.hitFlash > 0.2,
  });

  if (!drewSprite) {
    ctx.save();
    ctx.translate(shiverX, -hop);
    ctx.fillStyle = bossDef.suitColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -8, -18, 16, 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.warmth < 25 ? '#dbeafe' : '#ffedd5';
    ctx.beginPath();
    ctx.arc(0, -26, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Crisp action swing arc
  if (p.swingAnim > 0.15) {
    ctx.save();
    ctx.strokeStyle = isFever ? '#fde047' : '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.globalAlpha = p.swingAnim * 0.85;
    ctx.beginPath();
    const startA = p.facing > 0 ? -0.95 : Math.PI - 0.75;
    ctx.arc(p.facing * 9, -18, 19, startA, startA + 1.35);
    ctx.stroke();
    ctx.restore();
  }

  // Overhead slim HP & Warmth bar only when hurt or getting cold
  if (p.hp < p.maxHp * 0.98 || p.warmth < 70) {
    const barW = 32;
    const barY = -54;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRectPath(ctx, -barW / 2 - 1.5, barY - 1.5, barW + 3, 9, 3);
    ctx.fill();

    const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
    ctx.fillStyle = hpRatio < 0.3 ? '#ef4444' : '#22c55e';
    ctx.fillRect(-barW / 2, barY, barW * hpRatio, 2.8);

    const wRatio = Math.max(0, Math.min(1, p.warmth / 100));
    ctx.fillStyle = wRatio < 0.25 ? '#38bdf8' : '#f97316';
    ctx.fillRect(-barW / 2, barY + 3.4, barW * wRatio, 2.8);
  }

  // Era 5+ Signature Visual: Orbiting Cyber Companion Drone
  if (state.hqLevel >= 5) {
    const orbitA = state.time * 2.6;
    const dx = Math.cos(orbitA) * 28;
    const dy = -34 + Math.sin(orbitA * 1.4) * 6;
    ctx.save();
    ctx.translate(dx, dy);
    // Soft cyan thruster glow
    ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    // Sleek drone chassis
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing lens eye
    ctx.fillStyle = state.hqLevel >= 6 ? '#facc15' : '#67e8f9';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function getHenchmanTaskTag(h: Readonly<Henchman>): string {
  if (h.assignment.kind === 'defend') return `⚔️ 防衛 ${h.name}`;
  if (h.assignment.kind === 'operate') return `🏪 運営 ${h.name}`;
  if (h.assignment.kind === 'build_facility') return `🔨 建設担当`;
  if (h.assignment.kind === 'develop_hq') return `🏗️ 開発担当`;
  switch (h.state) {
    case 'stoke_fire':
      return `🔥 薪くべ`;
    case 'build_assist':
      return `🔨 建設`;
    case 'collect_hut':
    case 'collect_cash':
      return `📦 回収`;
    case 'chase_raider':
      return `⚔️ 撃退`;
    case 'return_wood':
      return `🪵 運搬`;
    case 'harvest':
      return `⛏️ ${h.name}`;
    default:
      return `⛏️ ${h.name}`;
  }
}

function resolveEraAllySpriteId(
  assets: SpriteAssetManager,
  baseSpriteId: string,
  hqLevel: number
): string {
  const family =
    baseSpriteId === 'ally_tama' || baseSpriteId === 'ally_kuro'
      ? 'ally_tama'
      : 'ally_pochi';
  const maxEra = Math.min(6, Math.max(1, Math.floor(hqLevel)));
  for (let era = maxEra; era >= 2; era--) {
    const candidate = `${family}_era${era}`;
    if (assets.getSprite(candidate)) return candidate;
  }
  return baseSpriteId;
}

function resolveEraEnemySpriteId(
  assets: SpriteAssetManager,
  baseSpriteId: string,
  hqLevel: number
): string {
  const family =
    baseSpriteId === 'enemy_elite_thug' || baseSpriteId === 'enemy_rival_boss'
      ? 'enemy_elite_thug'
      : 'enemy_punk_boy';
  const maxEra = Math.min(6, Math.max(1, Math.floor(hqLevel)));
  for (let era = maxEra; era >= 2; era--) {
    const candidate = `${family}_era${era}`;
    if (assets.getSprite(candidate)) return candidate;
  }
  return baseSpriteId;
}

export function drawHenchman(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  h: Readonly<Henchman>,
  hqLevel = 1
): void {
  const allyDef = ALLIES[h.allyId];
  const moveRatio = h.state === 'idle' ? 0.15 : h.state === 'operate_facility' ? 0.45 : 0.85;
  const hop = Math.abs(Math.sin(h.walkPhase)) * 2.8 * moveRatio;

  ctx.save();
  ctx.translate(h.x, h.y);

  // Colored strategic role aura & badge
  let ringFill = 'rgba(56, 189, 248, 0.26)';
  let ringStroke = '#38bdf8';
  let pillFill = 'rgba(12, 34, 64, 0.86)';
  let pillText = '#e0f2fe';

  if (h.assignment.kind === 'defend') {
    ringFill = 'rgba(239, 68, 68, 0.26)';
    ringStroke = '#ef4444';
    pillFill = 'rgba(127, 29, 29, 0.88)';
    pillText = '#fecaca';
  } else if (h.assignment.kind === 'operate') {
    ringFill = 'rgba(16, 185, 129, 0.28)';
    ringStroke = '#10b981';
    pillFill = 'rgba(6, 78, 59, 0.90)';
    pillText = '#a7f3d0';
  } else if (h.assignment.kind === 'build_facility' || h.assignment.kind === 'develop_hq') {
    ringFill = 'rgba(250, 204, 21, 0.24)';
    ringStroke = '#facc15';
    pillFill = 'rgba(66, 32, 6, 0.88)';
    pillText = '#fef08a';
  }

  ctx.fillStyle = ringFill;
  ctx.beginPath();
  ctx.ellipse(0, 3, 14, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ringStroke;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 3, 14, 6.4, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 9.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (h.carriedStack.length > 0) {
    drawCarriedStack(ctx, assets, h.carriedStack, -h.facingVisual * 10, 0, 0, hop);
  }

  const spriteId = resolveEraAllySpriteId(assets, allyDef?.spriteId ?? 'ally_pochi', hqLevel);
  const drew = drawAnimatedCharacterSprite(ctx, assets, spriteId, {
    x: 0,
    y: 2,
    facingVisual: h.facingVisual,
    moveAngle: h.moveAngle,
    walkPhase: h.walkPhase,
    moveRatio,
    swingAnim: h.swingAnim,
  });

  if (!drew) {
    ctx.fillStyle = h.capColor;
    ctx.beginPath();
    ctx.arc(0, -14 - hop, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp compact role-colored ally task/name badge
  const tag = getHenchmanTaskTag(h);
  ctx.font = '800 9.5px "Noto Sans JP", system-ui, sans-serif';
  const tw = Math.max(42, ctx.measureText(tag).width + 10);
  const tagY = -52;
  ctx.fillStyle = pillFill;
  ctx.strokeStyle = ringStroke;
  ctx.lineWidth = 1.3;
  roundRectPath(ctx, -tw / 2, tagY, tw, 15, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pillText;
  ctx.textAlign = 'center';
  ctx.fillText(tag, 0, tagY + 10.8);

  ctx.restore();
}

export function drawCustomer(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  c: Readonly<Customer>,
  hqLevel = 1
): void {
  const mobDef = MOBS[c.archetype];
  const moveRatio = c.state === 'buying' ? 0.05 : 0.78;

  ctx.save();
  ctx.translate(c.x, c.y);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 2.5, 8.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  const drew = drawAnimatedCharacterSprite(ctx, assets, mobDef.spriteId, {
    x: 0,
    y: 2,
    facingVisual: c.facingVisual,
    moveAngle: c.moveAngle,
    walkPhase: c.walkPhase,
    moveRatio,
  });

  if (!drew) {
    ctx.fillStyle = c.shirtColor;
    ctx.beginPath();
    ctx.arc(0, -12, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (c.state === 'buying') {
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hqLevel <= 3 ? '🪙' : '💵', 0, -36);
  }

  ctx.restore();
}

export function drawRaider(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  r: Readonly<Raider>,
  hqLevel = 1
): void {
  const def = ENEMIES[r.archetype];
  const bossDef = r.eraBossId ? getEraBossById(r.eraBossId) : null;
  const moveRatio = 0.8;

  // Era Boss danger telegraph ring (world-space around telegraph center, rendered beneath sprites)
  if (bossDef && r.telegraphTimer > 0 && r.telegraphMax > 0) {
    const progress = Math.max(0, Math.min(1, 1 - r.telegraphTimer / r.telegraphMax));
    ctx.save();
    ctx.translate(r.telegraphX, r.telegraphY);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, r.telegraphRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, r.telegraphRadius * progress, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bossDef.telegraphColor;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r.telegraphRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(r.x, r.y);

  // Era Boss double golden aura ring OR regular crimson hazard ring
  if (bossDef) {
    const pulse = 1 + Math.sin(r.walkPhase * 0.5) * 0.06;
    ctx.fillStyle = 'rgba(220, 38, 38, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 27 * pulse, 12.5 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 4, 27 * pulse, 12.5 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.58)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 4, 34 * pulse, 16 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const rx = r.isBoss ? 19 : 14;
    const ry = r.isBoss ? 8.5 : 6.4;
    ctx.fillStyle = r.isBoss ? 'rgba(220, 38, 38, 0.36)' : 'rgba(239, 68, 68, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 3, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = r.isBoss ? '#facc15' : '#ef4444';
    ctx.lineWidth = r.isBoss ? 2.8 : 2.3;
    ctx.beginPath();
    ctx.ellipse(0, 3, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Frost slow debuff aura & ice crystals
  if (r.slowTimer > 0) {
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 3, 21, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = i * ((Math.PI * 2) / 3) + 0.4;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(Math.cos(a) * 14 - 2, -16 + Math.sin(a) * 6 - 2, 4, 4);
    }
  }

  const spriteId = bossDef
    ? bossDef.spriteId
    : resolveEraEnemySpriteId(assets, def.spriteId, hqLevel);
  const drew = drawAnimatedCharacterSprite(ctx, assets, spriteId, {
    x: 0,
    y: 2,
    facingVisual: r.facingVisual,
    moveAngle: r.moveAngle,
    walkPhase: r.walkPhase,
    moveRatio,
    hitFlash: r.hitFlash > 0.15,
  });

  if (!drew) {
    ctx.fillStyle = def.jacketColor;
    ctx.beginPath();
    ctx.arc(0, -16, bossDef ? 16 : r.isBoss ? 12 : 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Always-visible crimson enemy threat tag + HP bar
  const badgeLabel = bossDef
    ? `👑 ${bossDef.nameJa}`
    : r.isBoss
    ? hqLevel >= 5
      ? '👑 機甲総長'
      : hqLevel >= 4
      ? '👑 蒸気将軍'
      : hqLevel >= 3
      ? '👑 黒騎士将'
      : hqLevel >= 2
      ? '👑 敵将'
      : '👑 族長'
    : r.archetype === 'elite_thug'
    ? '💀 強敵'
    : '⚔️ 敵';
  const barW = bossDef ? 56 : r.isBoss ? 44 : 30;
  const barY = bossDef ? -72 : r.isBoss ? -56 : -47;

  ctx.font = '900 9.5px "Noto Sans JP", system-ui, sans-serif';
  const tw = Math.max(barW + 8, ctx.measureText(badgeLabel).width + 10);
  ctx.fillStyle = bossDef || r.isBoss ? 'rgba(127, 29, 29, 0.94)' : 'rgba(153, 27, 27, 0.90)';
  ctx.strokeStyle = bossDef || r.isBoss ? '#facc15' : '#fca5a5';
  ctx.lineWidth = 1.3;
  roundRectPath(ctx, -tw / 2, barY - 16, tw, 14.5, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = bossDef || r.isBoss ? '#fef08a' : '#fee2e2';
  ctx.textAlign = 'center';
  ctx.fillText(badgeLabel, 0, barY - 5.4);

  // Always-visible HP bar directly under threat badge
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  roundRectPath(ctx, -barW / 2 - 1, barY - 0.5, barW + 2, 5.5, 2.5);
  ctx.fill();
  ctx.fillStyle = bossDef || r.isBoss ? '#f59e0b' : '#ef4444';
  const ratio = Math.max(0, Math.min(1, r.hp / Math.max(1, r.maxHp)));
  ctx.fillRect(-barW / 2, barY + 0.5, barW * ratio, 3.5);

  ctx.restore();
}

export function drawCaravanWagon(
  ctx: CanvasRenderingContext2D,
  state: Readonly<GameState>
): void {
  const we = state.worldEvent;
  if (we.activeId !== 'caravan' || we.caravanClaimed) return;

  const bob = Math.sin(state.time * 3.5) * 1.6;
  const pulse = 1 + Math.sin(state.time * 5.2) * 0.04;
  ctx.save();
  ctx.translate(we.caravanX, we.caravanY);

  // Ground shadow & golden invite aura
  ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 44 * pulse, 20 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Wooden covered merchant wagon
  ctx.translate(0, bob);
  ctx.fillStyle = '#92400e';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -28, -14, 56, 18, 5);
  ctx.fill();
  ctx.stroke();

  // Striped canopy
  ctx.fillStyle = '#fef3c7';
  roundRectPath(ctx, -26, -34, 52, 22, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d97706';
  ctx.fillRect(-14, -33, 8, 19);
  ctx.fillRect(6, -33, 8, 19);

  // Wheels
  for (const wx of [-16, 16]) {
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(wx, 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(wx, 5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Prompt badge
  const lbl = `🐪 キャラバン（${Math.ceil(we.timer)}s）`;
  ctx.font = '900 10px "Noto Sans JP", system-ui, sans-serif';
  const tw = ctx.measureText(lbl).width + 12;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, -tw / 2, -56, tw, 17, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.fillText(lbl, 0, -44);

  ctx.restore();
}

export function drawWildAnimal(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  a: Readonly<import('../sim/types').WildAnimal>
): void {
  const speedMag = Math.hypot(a.vx, a.vy);
  const moveRatio = Math.min(1, speedMag / 95);
  const hop = moveRatio > 0.08 ? Math.abs(Math.sin(a.walkPhase)) * (a.species === 'rabbit' ? 5.2 : 3.2) * moveRatio : 0;

  ctx.save();
  ctx.translate(a.x, a.y);

  // Soft ground shadow
  const shScale = 1 - hop * 0.03;
  const rx = a.species === 'mammoth' ? 20 : a.species === 'rabbit' ? 10 : 14;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 3, rx * shScale, rx * 0.42 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();

  const spriteId = `animal_${a.species}`;
  const drew = drawAnimatedCharacterSprite(ctx, assets, spriteId, {
    x: 0,
    y: 2,
    facingVisual: a.facingVisual,
    moveAngle: a.moveAngle,
    walkPhase: a.walkPhase,
    moveRatio,
    hitFlash: a.hitFlash > 0.15,
  });

  if (!drew) {
    ctx.fillStyle = a.species === 'rabbit' ? '#f8fafc' : a.species === 'wolf' ? '#94a3b8' : '#92400e';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -10 - hop, rx * 0.8, rx * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Show compact HP bar when damaged
  if (a.hp < a.maxHp) {
    const barW = a.species === 'mammoth' ? 38 : 26;
    const barY = a.species === 'mammoth' ? -56 : -38;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    roundRectPath(ctx, -barW / 2 - 1, barY - 1, barW + 2, 5.5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    const ratio = Math.max(0, Math.min(1, a.hp / Math.max(1, a.maxHp)));
    ctx.fillRect(-barW / 2, barY, barW * ratio, 3.5);
  }

  ctx.restore();
}

