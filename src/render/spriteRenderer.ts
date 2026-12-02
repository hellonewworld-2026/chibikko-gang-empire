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

export interface AnimatedCharDrawOptions {
  readonly x: number;
  readonly y: number;
  /** Smoothly interpolated horizontal facing in [-1, 1] for crisp 3D-like turn */
  readonly facingVisual: number;
  /** Movement angle in radians (0 = right, PI/2 = down/front, -PI/2 = up/back) */
  readonly moveAngle: number;
  /** Continuous walk animation phase */
  readonly walkPhase: number;
  /** Normalized movement speed ratio 0..1 */
  readonly moveRatio: number;
  /** 0..1 attack/harvest swing recoil */
  readonly swingAnim?: number;
  readonly scale?: number;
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

  ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
  if (opts.hitFlash) {
    // GPU-safe hit highlight (avoids ctx.filter Skia texture corruption on Android Chrome)
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.42;
    ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
  }
  ctx.restore();
  return true;
}

/**
 * Draws a character sprite with either:
 * 1) Full 8-direction x N-frame 3D Blender sprite sheet (when `entry.sheet` is present), OR
 * 2) Lively 2.5D squash-and-stretch, smooth turn interpolation, lean, and action punch.
 */
export function drawAnimatedCharacterSprite(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  spriteId: string,
  opts: AnimatedCharDrawOptions
): boolean {
  const loaded = assets.getSprite(spriteId);
  if (!loaded) return false;

  const { image, entry } = loaded;
  const dw = entry.displayWidth;
  const dh = entry.displayHeight;
  const baseScale = opts.scale ?? 1;
  const move = Math.max(0, Math.min(1, opts.moveRatio));
  const swing = opts.swingAnim ?? 0;

  // Elastic figure squash-and-stretch during locomotion + idle breathing
  const strideWave = Math.sin(opts.walkPhase * 2);
  const idleBreath = Math.sin(opts.walkPhase * 0.5) * 0.015 * (1 - move);
  const hop = move > 0.05 ? Math.abs(Math.sin(opts.walkPhase)) * 3.6 * move : 0;

  // On takeoff/apex: stretch vertically; on landing: squash horizontally
  const squashY = 1 + strideWave * 0.065 * move + idleBreath + swing * 0.08;
  const squashX = 1 - strideWave * 0.055 * move - idleBreath * 0.6 - swing * 0.04;

  // Forward stride tilt + crisp action windup/follow-through
  const dirSign = opts.facingVisual >= 0 ? 1 : -1;
  const walkLean = Math.sin(opts.walkPhase) * 0.06 * move + dirSign * 0.04 * move;
  const swingTilt = swing > 0 ? dirSign * Math.sin(swing * Math.PI) * 0.24 : 0;

  ctx.save();
  ctx.translate(opts.x, opts.y - hop);
  ctx.rotate(walkLean + swingTilt);

  if (entry.sheet) {
    // 8-direction 3D rendered sprite sheet!
    // Directions ordered clockwise starting from South/Front (PI/2):
    // 0:S, 1:SE, 2:E, 3:NE, 4:N, 5:NW, 6:W, 7:SW
    const dirs = Math.max(1, entry.sheet.directions);
    const frames = Math.max(1, entry.sheet.framesPerDir);
    const relAngle = ((Math.PI / 2 - opts.moveAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const dirIdx = Math.round((relAngle / (Math.PI * 2)) * dirs) % dirs;
    const frameIdx =
      move > 0.08
        ? Math.floor(((opts.walkPhase / (Math.PI * 2)) % 1 + 1) % 1 * frames) % frames
        : 0;

    const sxPx = frameIdx * entry.sheet.frameWidth;
    const syPx = dirIdx * entry.sheet.frameHeight;

    ctx.scale(baseScale * squashX, baseScale * squashY);
    ctx.drawImage(
      image,
      sxPx,
      syPx,
      entry.sheet.frameWidth,
      entry.sheet.frameHeight,
      -dw * entry.anchorX,
      -dh * entry.anchorY,
      dw,
      dh
    );
    if (opts.hitFlash) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.48;
      ctx.drawImage(
        image,
        sxPx,
        syPx,
        entry.sheet.frameWidth,
        entry.sheet.frameHeight,
        -dw * entry.anchorX,
        -dh * entry.anchorY,
        dw,
        dh
      );
    }
  } else {
    // Crisp horizontal facing flip without paper-thin card squashing (avoids flat 2D card-spin look)
    const facingDefault = entry.facingDefault ?? 1;
    const flipX = opts.facingVisual * facingDefault >= 0 ? 1 : -1;

    ctx.scale(baseScale * squashX * flipX, baseScale * squashY);
    ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
    if (opts.hitFlash) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.48;
      ctx.drawImage(image, -dw * entry.anchorX, -dh * entry.anchorY, dw, dh);
    }
  }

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
