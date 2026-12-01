import { DOCTRINES } from '../data/doctrines';
import {
  computeTileWarmth,
  isSectorUnlockable,
  isTileUnlocked,
  TILE_SIZE,
  tileToWorldTopLeft,
} from '../sim/grid';
import { getActiveHeatSources } from '../sim/state';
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

    this.rebuild(ctx, state);
  }

  private rebuild(ctx: CanvasRenderingContext2D, state: GameState): void {
    const { worldWidth, worldHeight, hqX, hqY } = state.stage;
    const grid = state.grid;
    const { origin } = grid;
    const heatSources = getActiveHeatSources(state);
    const domPath = state.empire.dominantPath;
    const domDef = domPath ? DOCTRINES[domPath] : null;

    // 1. Base frozen winter snow fill
    ctx.fillStyle = '#dcebf9';
    ctx.fillRect(0, 0, worldWidth, worldHeight);

    // Subtle snow drifts in outer snowfields
    ctx.fillStyle = '#cfe2f4';
    const mounds: ReadonlyArray<readonly [number, number, number, number]> = [
      [300, 290, 170, 72],
      [1640, 290, 190, 78],
      [340, 1220, 185, 76],
      [1620, 1200, 185, 74],
      [1000, 210, 220, 62],
      [1010, 1340, 210, 62],
    ];
    for (const [mx, my, rx, ry] of mounds) {
      ctx.beginPath();
      ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Render every 64x64 square tile (unlocked warm turf vs locked snow)
    for (let ty = 0; ty < origin.rows; ty++) {
      for (let tx = 0; tx < origin.cols; tx++) {
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);
        const unlocked = isTileUnlocked(grid, tx, ty);
        const warmth = computeTileWarmth(grid, tx, ty, heatSources);
        const checker = (tx + ty) % 2 === 0;

        if (unlocked) {
          // Warm earthen tile (shifts slightly richer with Era / warmth)
          if (state.hqLevel >= 6) {
            ctx.fillStyle = checker ? '#f3da9b' : '#ebd08f';
          } else if (state.hqLevel >= 4) {
            ctx.fillStyle = checker ? '#d8ccb9' : '#cfc2ae';
          } else {
            ctx.fillStyle = checker ? '#d9be94' : '#d1b487';
          }
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

          // Bonfire tile-by-tile warm orange tint
          if (warmth > 0.35) {
            const glowAlpha = Math.min(0.42, (warmth - 0.35) * 0.65);
            ctx.fillStyle = `rgba(251, 146, 60, ${glowAlpha.toFixed(3)})`;
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          }

          // Subtle inner tile bevel & mortar line
          ctx.strokeStyle = 'rgba(120, 83, 45, 0.24)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        } else {
          // Locked snow tile: subtle checkerboard frost + crisp square grid lines
          if (checker) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          }
          // Cold blue tint further away from core
          if (warmth > 0.1) {
            ctx.fillStyle = `rgba(253, 186, 116, ${(warmth * 0.14).toFixed(3)})`;
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          }
          ctx.strokeStyle = 'rgba(148, 178, 210, 0.28)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        }
      }
    }

    // 3. Cleared obstacle thawed patches (subtle square-tinted melt)
    for (const obs of state.obstacles) {
      if (!obs.cleared) continue;
      ctx.fillStyle = 'rgba(217, 190, 148, 0.45)';
      ctx.fillRect(obs.x - 28, obs.y - 28, 56, 56);
    }

    // 4. Crisp outer border around unlocked square territory (tile edges touching snow)
    ctx.save();
    ctx.strokeStyle = domDef ? `${domDef.themeColor}cc` : 'rgba(234, 88, 12, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'square';
    for (let ty = 0; ty < origin.rows; ty++) {
      for (let tx = 0; tx < origin.cols; tx++) {
        if (!isTileUnlocked(grid, tx, ty)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);
        if (!isTileUnlocked(grid, tx, ty - 1)) {
          ctx.beginPath();
          ctx.moveTo(x, y + 1);
          ctx.lineTo(x + TILE_SIZE, y + 1);
          ctx.stroke();
        }
        if (!isTileUnlocked(grid, tx, ty + 1)) {
          ctx.beginPath();
          ctx.moveTo(x, y + TILE_SIZE - 1);
          ctx.lineTo(x + TILE_SIZE, y + TILE_SIZE - 1);
          ctx.stroke();
        }
        if (!isTileUnlocked(grid, tx - 1, ty)) {
          ctx.beginPath();
          ctx.moveTo(x + 1, y);
          ctx.lineTo(x + 1, y + TILE_SIZE);
          ctx.stroke();
        }
        if (!isTileUnlocked(grid, tx + 1, ty)) {
          ctx.beginPath();
          ctx.moveTo(x + TILE_SIZE - 1, y);
          ctx.lineTo(x + TILE_SIZE - 1, y + TILE_SIZE);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // 5. Dashed highlight borders around adjacent unlockable snow sectors (Ch 1+)
    if (state.hqLevel > 1 || state.primitive.chapter >= 1) {
      ctx.save();
      for (const sector of grid.sectors) {
        if (!isSectorUnlockable(grid, sector)) continue;
        const topLeft = tileToWorldTopLeft(origin, sector.rect.tx, sector.rect.ty);
        const sw = sector.rect.w * TILE_SIZE;
        const sh = sector.rect.h * TILE_SIZE;

        ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
        ctx.fillRect(topLeft.x + 2, topLeft.y + 2, sw - 4, sh - 4);

        ctx.strokeStyle = 'rgba(2, 132, 199, 0.52)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(topLeft.x + 3, topLeft.y + 3, sw - 6, sh - 6);
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 6. Connecting dirt paths from central bonfire to built facilities
    ctx.strokeStyle = domDef ? `${domDef.pavingColor}48` : 'rgba(161, 121, 72, 0.32)';
    ctx.lineWidth = 14;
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
