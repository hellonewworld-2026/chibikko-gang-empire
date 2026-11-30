import { DOCTRINES } from '../data/doctrines';
import { getWarmRadius } from '../sim/state';
import type { GameState } from '../sim/types';

export class GroundCache {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private cachedWidth = 0;
  private cachedHeight = 0;

  public draw(ctx: CanvasRenderingContext2D, state: GameState): void {
    const w = state.stage.worldWidth;
    const h = state.stage.worldHeight;

    if (!this.canvas || this.cachedWidth !== w || this.cachedHeight !== h) {
      if (typeof document !== 'undefined') {
        this.canvas = document.createElement('canvas');
        this.canvas.width = w;
        this.canvas.height = h;
        this.ctx = this.canvas.getContext('2d');
        this.cachedWidth = w;
        this.cachedHeight = h;
        state.groundCacheDirty = true;
      }
    }

    if (this.canvas && this.ctx) {
      if (state.groundCacheDirty) {
        this.rebuild(this.ctx, state);
        state.groundCacheDirty = false;
      }
      ctx.drawImage(this.canvas, 0, 0);
      return;
    }

    // Fallback direct draw
    this.rebuild(ctx, state);
  }

  private rebuild(ctx: CanvasRenderingContext2D, state: GameState): void {
    const { worldWidth, worldHeight, hqX, hqY } = state.stage;
    const warmR = getWarmRadius(state);
    const domPath = state.empire.dominantPath;
    const domDef = domPath ? DOCTRINES[domPath] : null;

    // 1. Base frozen winter ground
    ctx.fillStyle = '#e5f0fb';
    ctx.fillRect(0, 0, worldWidth, worldHeight);

    // Subtle snow drifts & zone boundary rings
    ctx.fillStyle = '#cfe2f5';
    const mounds: ReadonlyArray<readonly [number, number, number, number]> = [
      [320, 310, 170, 75],
      [1620, 290, 200, 82],
      [350, 1210, 190, 80],
      [1610, 1180, 185, 76],
      [1010, 230, 230, 68],
      [1020, 1340, 220, 66],
      [250, 760, 130, 110],
      [1760, 740, 130, 110],
    ];
    for (const [mx, my, rx, ry] of mounds) {
      ctx.beginPath();
      ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle cold zone guide rings in snow outskirts
    ctx.save();
    ctx.setLineDash([12, 16]);
    ctx.lineWidth = 2;
    for (const zone of state.stage.zones) {
      if (zone.id === 1 || zone.maxDist > 900) continue;
      ctx.strokeStyle =
        zone.id === 2
          ? 'rgba(148, 163, 184, 0.25)'
          : zone.id === 3
          ? 'rgba(56, 189, 248, 0.28)'
          : 'rgba(239, 68, 68, 0.25)';
      ctx.beginPath();
      ctx.arc(hqX, hqY, zone.maxDist, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Cleared obstacle thawed patches
    for (const obs of state.obstacles) {
      if (!obs.cleared) continue;
      const g = ctx.createRadialGradient(obs.x, obs.y, 10, obs.x, obs.y, obs.radius + 36);
      g.addColorStop(0, 'rgba(231, 211, 175, 0.72)');
      g.addColorStop(1, 'rgba(231, 211, 175, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius + 36, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Melted warm turf circle around HQ
    const warmGrad = ctx.createRadialGradient(hqX, hqY, warmR * 0.2, hqX, hqY, warmR);
    if (state.hqLevel >= 6) {
      warmGrad.addColorStop(0, '#fef3c7');
      warmGrad.addColorStop(0.65, '#f4d998');
      warmGrad.addColorStop(0.92, '#d8b473');
      warmGrad.addColorStop(1, 'rgba(216, 180, 115, 0)');
    } else if (state.hqLevel >= 4) {
      warmGrad.addColorStop(0, '#e5d8c5');
      warmGrad.addColorStop(0.75, '#cfc1ab');
      warmGrad.addColorStop(0.94, '#b8a993');
      warmGrad.addColorStop(1, 'rgba(184, 169, 147, 0)');
    } else {
      warmGrad.addColorStop(0, '#ead8b8');
      warmGrad.addColorStop(0.72, '#d8c29d');
      warmGrad.addColorStop(0.94, '#bfa882');
      warmGrad.addColorStop(1, 'rgba(191, 168, 130, 0)');
    }
    ctx.fillStyle = warmGrad;
    ctx.beginPath();
    ctx.arc(hqX, hqY, warmR, 0, Math.PI * 2);
    ctx.fill();

    // 4. Era & 5-Path Empire signature plaza paving!
    ctx.save();
    ctx.beginPath();
    ctx.arc(hqX, hqY, warmR * 0.88, 0, Math.PI * 2);
    ctx.clip();

    // Cobblestone grid
    ctx.strokeStyle = 'rgba(120, 95, 65, 0.14)';
    ctx.lineWidth = 1.5;
    const step = 48;
    for (let x = hqX - warmR; x <= hqX + warmR; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, hqY - warmR);
      ctx.lineTo(x, hqY + warmR);
      ctx.stroke();
    }
    for (let y = hqY - warmR; y <= hqY + warmR; y += step) {
      ctx.beginPath();
      ctx.moveTo(hqX - warmR, y);
      ctx.lineTo(hqX + warmR, y);
      ctx.stroke();
    }

    // 5-Path Empire themed radial avenue / plaza accent
    if (domDef) {
      ctx.fillStyle = `${domDef.pavingColor}2a`;
      ctx.fillRect(hqX - 38, hqY - warmR * 0.82, 76, warmR * 1.64);
      ctx.fillRect(hqX - warmR * 0.82, hqY - 32, warmR * 1.64, 64);

      ctx.strokeStyle = `${domDef.themeColor}55`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(hqX, hqY, Math.min(warmR * 0.55, 220), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Warm border glow ring
    ctx.strokeStyle = domDef ? `${domDef.themeColor}88` : 'rgba(249, 115, 22, 0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(hqX, hqY, warmR * 0.96, 0, Math.PI * 2);
    ctx.stroke();

    // Connecting paths to built facilities
    ctx.strokeStyle = domDef ? `${domDef.pavingColor}55` : 'rgba(180, 145, 95, 0.35)';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    for (const def of state.stage.facilities) {
      if (!state.facilities[def.id].built) continue;
      ctx.beginPath();
      ctx.moveTo(hqX, hqY);
      ctx.lineTo(def.padX, def.padY);
      ctx.stroke();
    }
  }
}
