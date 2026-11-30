import type { SpriteAssetManager } from '../core/assets';
import {
  ALLIES,
  ENEMIES,
  getBossStageDef,
  MOBS,
} from '../data/characters';
import { ITEMS, type CarryItemId, type ItemId } from '../data/items';
import type { Customer, GameState, Henchman, Raider } from '../sim/types';
import { drawManagedSprite, roundRectPath } from './spriteRenderer';

export function drawItemIconWorld(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  item: ItemId,
  x: number,
  y: number,
  scale = 1
): void {
  const def = ITEMS[item];
  if (drawManagedSprite(ctx, assets, def.spriteId, { x, y, scale })) {
    return;
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (item === 'wood') {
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
  const visCount = Math.min(20, stack.length);
  for (let i = 0; i < visCount; i++) {
    const item = stack[i];
    const swayMult = (i + 1) * 0.62;
    const sx = baseX + swayX * swayMult;
    const sy = -16 - i * 4.5 + swayY * swayMult * 0.35 - hop * 0.5;
    drawItemIconWorld(ctx, assets, item, sx, sy, 0.9);
  }
}

export function drawPlayerBoss(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  state: Readonly<GameState>
): void {
  const p = state.player;
  const bossDef = getBossStageDef(state.hqLevel);
  const hop = Math.abs(Math.sin(p.walkPhase)) * 5.5;
  const tilt = Math.sin(p.walkPhase) * 0.075 + (p.swingAnim > 0 ? p.facing * p.swingAnim * 0.22 : 0);
  const isFever = state.fever.activeTimer > 0;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Boss Time fiery golden aura OR rank aura
  if (isFever) {
    const pulse = 1 + Math.sin(state.time * 16) * 0.12;
    const auraGrad = ctx.createRadialGradient(0, -10, 6, 0, -10, 42 * pulse);
    auraGrad.addColorStop(0, 'rgba(250, 204, 21, 0.65)');
    auraGrad.addColorStop(0.6, 'rgba(249, 115, 22, 0.35)');
    auraGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, -10, 42 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = isFever
    ? 'rgba(251, 146, 60, 0.95)'
    : state.hqLevel >= 6
    ? 'rgba(250, 204, 21, 0.9)'
    : 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = isFever ? 3.5 : 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 6, 22, 10, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 18, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Multi-resource physical backpack stack behind boss
  drawCarriedStack(ctx, assets, p.carriedStack, -p.facing * 18, p.stackSwayX, p.stackSwayY, hop);

  // Shiver jitter if freezing
  const shiverX = p.warmth < 25 ? Math.sin(state.time * 42) * 1.8 : 0;

  // Try Nano-Banana 2-head-tall PVC figure sprite first!
  const drewSprite = drawManagedSprite(ctx, assets, bossDef.spriteId, {
    x: shiverX,
    y: 4 - hop,
    facing: p.facing >= 0 ? 1 : -1,
    rotation: tilt,
    scale: isFever ? 1.07 : 1.0,
    hitFlash: p.hitFlash > 0.2,
  });

  if (!drewSprite) {
    // Stylized 2-head-tall fallback
    ctx.save();
    ctx.translate(shiverX, -hop);
    ctx.rotate(tilt);
    ctx.fillStyle = bossDef.suitColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -12, -26, 24, 24, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.warmth < 25 ? '#dbeafe' : '#ffedd5';
    ctx.beginPath();
    ctx.arc(0, -38, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Swing arc flash on harvest/attack
  if (p.swingAnim > 0.15) {
    ctx.save();
    ctx.strokeStyle = isFever ? '#fde047' : '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.globalAlpha = p.swingAnim * 0.85;
    ctx.beginPath();
    const startA = p.facing > 0 ? -1.0 : Math.PI - 0.8;
    ctx.arc(p.facing * 12, -26, 28, startA, startA + 1.4);
    ctx.stroke();
    ctx.restore();
  }

  // Overhead compact HP & Warmth bars when injured or chilly
  if (p.hp < p.maxHp || p.warmth < 95) {
    const barW = 46;
    const barY = -88;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    roundRectPath(ctx, -barW / 2 - 2, barY - 2, barW + 4, 13, 4);
    ctx.fill();

    // HP bar
    const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
    ctx.fillStyle = hpRatio < 0.3 ? '#ef4444' : '#22c55e';
    ctx.fillRect(-barW / 2, barY, barW * hpRatio, 4);

    // Warmth bar
    const wRatio = Math.max(0, Math.min(1, p.warmth / 100));
    ctx.fillStyle = wRatio < 0.25 ? '#38bdf8' : '#f97316';
    ctx.fillRect(-barW / 2, barY + 5, barW * wRatio, 4);
  }

  ctx.restore();
}

export function drawHenchman(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  h: Readonly<Henchman>
): void {
  const allyDef = ALLIES[h.allyId];
  const hop = Math.abs(Math.sin(h.walkPhase)) * 4;
  const tilt = Math.sin(h.walkPhase) * 0.07;

  ctx.save();
  ctx.translate(h.x, h.y);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (h.carriedStack.length > 0) {
    drawCarriedStack(ctx, assets, h.carriedStack, -h.facing * 14, 0, 0, hop);
  }

  const drew = drawManagedSprite(ctx, assets, allyDef?.spriteId ?? 'ally_pochi', {
    x: 0,
    y: 4 - hop,
    facing: h.facing >= 0 ? 1 : -1,
    rotation: tilt,
  });

  if (!drew) {
    ctx.fillStyle = h.capColor;
    ctx.beginPath();
    ctx.arc(0, -18 - hop, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Name badge
  ctx.font = '800 10px "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  roundRectPath(ctx, -22, 8, 44, 14, 5);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(h.name, 0, 18.5);

  ctx.restore();
}

export function drawCustomer(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  c: Readonly<Customer>
): void {
  const mobDef = MOBS[c.archetype];
  const hop = Math.abs(Math.sin(c.walkPhase)) * 3.5;

  ctx.save();
  ctx.translate(c.x, c.y);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.20)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const drew = drawManagedSprite(ctx, assets, mobDef.spriteId, {
    x: 0,
    y: 3 - hop,
    facing: c.facing >= 0 ? 1 : -1,
  });

  if (!drew) {
    ctx.fillStyle = c.shirtColor;
    ctx.beginPath();
    ctx.arc(0, -16 - hop, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  if (c.state === 'buying') {
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💵', 0, -56 - hop);
  }

  ctx.restore();
}

export function drawRaider(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  r: Readonly<Raider>
): void {
  const def = ENEMIES[r.archetype];
  const hop = Math.abs(Math.sin(r.walkPhase)) * 4.5;
  const tilt = Math.sin(r.walkPhase) * 0.08;

  ctx.save();
  ctx.translate(r.x, r.y);

  // Red threat ring
  ctx.strokeStyle = r.isBoss ? 'rgba(239, 68, 68, 0.92)' : 'rgba(248, 113, 113, 0.65)';
  ctx.lineWidth = r.isBoss ? 3 : 2;
  ctx.beginPath();
  ctx.ellipse(0, 5, r.isBoss ? 24 : 16, r.isBoss ? 10 : 7, 0, 0, Math.PI * 2);
  ctx.stroke();

  const drew = drawManagedSprite(ctx, assets, def.spriteId, {
    x: 0,
    y: 4 - hop,
    facing: r.facing >= 0 ? 1 : -1,
    rotation: tilt,
    hitFlash: r.hitFlash > 0.15,
  });

  if (!drew) {
    ctx.fillStyle = def.jacketColor;
    ctx.beginPath();
    ctx.arc(0, -22 - hop, r.isBoss ? 18 : 13, 0, Math.PI * 2);
    ctx.fill();
  }

  // HP Bar
  const barW = r.isBoss ? 56 : 38;
  const barY = r.isBoss ? -92 : -74;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  roundRectPath(ctx, -barW / 2 - 1, barY - 1, barW + 2, 7, 3);
  ctx.fill();
  ctx.fillStyle = r.isBoss ? '#f59e0b' : '#ef4444';
  const ratio = Math.max(0, Math.min(1, r.hp / Math.max(1, r.maxHp)));
  ctx.fillRect(-barW / 2, barY, barW * ratio, 5);

  if (r.isBoss) {
    ctx.font = '900 10px "Noto Sans JP", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`👑 ${def.name}`, 0, barY - 4);
  }

  ctx.restore();
}
