import type { SpriteAssetManager } from '../core/assets';

export interface SpriteDrawOptions {
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly facing?: 1 | -1;
  readonly rotation?: number;
  readonly alpha?: number;
  readonly hitFlash?: boolean;
}

export function drawManagedSprite(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  spriteId: string,
  opts: SpriteDrawOptions
): boolean {
  const loaded = assets.getSprite(spriteId);
  if (!loaded) return false;

  const { image, entry } = loaded;
  const dw = entry.displayWidth;
  const dh = entry.displayHeight;
  const baseScale = opts.scale ?? 1;
  const facingDefault = entry.facingDefault ?? 1;
  const flipX = opts.facing && opts.facing !== facingDefault ? -1 : 1;
  const sx = (opts.scaleX ?? 1) * baseScale * flipX;
  const sy = (opts.scaleY ?? 1) * baseScale;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  if (opts.rotation) ctx.rotate(opts.rotation);
  if (opts.alpha !== undefined && opts.alpha < 1) ctx.globalAlpha *= opts.alpha;
  ctx.scale(sx, sy);

  if (opts.hitFlash) {
    ctx.filter = 'brightness(1.85) saturate(1.4)';
  }

  ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
  ctx.restore();
  return true;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
