import { DOCTRINES } from '../data/doctrines';
import { getDayNightVisual } from '../sim/dayNight';
import { getFacilityWorldPos } from '../sim/facilityPos';
import { getWarmRadius } from '../sim/state';
import type { GameState } from '../sim/types';

interface LightPoint {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
}

export class DayNightLightMap {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  public invalidate(): void {
    this.canvas = null;
    this.ctx = null;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    state: Readonly<GameState>
  ): void {
    if (!Number.isFinite(viewWidth) || !Number.isFinite(viewHeight) || viewWidth < 2 || viewHeight < 2) {
      return;
    }
    const visual = getDayNightVisual(state.dayNight);
    if (visual.ambientAlpha <= 0.02) return;

    const scale = 0.25;
    const lw = Math.max(64, Math.ceil(viewWidth * scale));
    const lh = Math.max(64, Math.ceil(viewHeight * scale));

    if (
      this.ctx &&
      typeof this.ctx.isContextLost === 'function' &&
      this.ctx.isContextLost()
    ) {
      this.canvas = null;
      this.ctx = null;
    }
    if (!this.canvas && typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.ctx = this.canvas.getContext('2d');
    }
    if (!this.canvas || !this.ctx) return;
    if (this.canvas.width !== lw || this.canvas.height !== lh) {
      this.canvas.width = lw;
      this.canvas.height = lh;
    }

    const lctx = this.ctx;
    const zoom = Number.isFinite(state.camZoom) && state.camZoom > 0.1 ? state.camZoom : 1;
    const toLightScreen = (wx: number, wy: number): { sx: number; sy: number } => ({
      sx: ((wx - state.camX) * zoom + viewWidth / 2) * scale,
      sy: ((wy - state.camY) * zoom + viewHeight / 2) * scale,
    });

    const domPath = state.empire.dominantPath;
    const domDef = domPath ? DOCTRINES[domPath] : null;
    const flicker = 1 + Math.sin(state.time * 11) * 0.05;

    const lights: LightPoint[] = [];

    // 1. Central HQ warm bonfire / Neo Empire tower glow
    lights.push({
      x: state.stage.hqX,
      y: state.stage.hqY - 12,
      radius: Math.max(190, getWarmRadius(state) * 0.65) * flicker,
      color: domDef ? domDef.nightGlowColor : '#fb923c',
      alpha: 0.42,
    });

    // 2. Built facilities lantern / window glow
    for (const def of state.stage.facilities) {
      if (!state.facilities[def.id].built) continue;
      const pos = getFacilityWorldPos(state, def);
      lights.push({
        x: pos.x,
        y: pos.y - 10,
        radius: 135 * flicker,
        color: def.kind === 'vault' ? '#facc15' : domDef ? domDef.secondaryGlowColor : '#fde047',
        alpha: 0.28,
      });
    }

    // 3. Player lantern / Boss Time fiery aura
    lights.push({
      x: state.player.x,
      y: state.player.y - 18,
      radius: state.fever.activeTimer > 0 ? 190 * flicker : 105,
      color: state.fever.activeTimer > 0 ? '#f59e0b' : '#fef08a',
      alpha: state.fever.activeTimer > 0 ? 0.45 : 0.18,
    });

    // 4. Golden crates glow
    for (const node of state.nodes) {
      if (node.respawnTimer <= 0 && (node.kind === 'golden_bonus' || node.kind === 'gold_container')) {
        lights.push({
          x: node.x,
          y: node.y,
          radius: 95,
          color: '#facc15',
          alpha: 0.3,
        });
      }
    }

    // Step A: Fill ambient darkness & carve soft light holes
    lctx.save();
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.globalAlpha = visual.ambientAlpha;
    lctx.fillStyle = visual.ambientColor;
    lctx.fillRect(0, 0, lw, lh);

    lctx.globalCompositeOperation = 'destination-out';
    lctx.globalAlpha = 1;
    for (const lt of lights) {
      const { sx, sy } = toLightScreen(lt.x, lt.y);
      const r = lt.radius * zoom * scale;
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(r) || r <= 2) continue;
      if (sx + r < 0 || sy + r < 0 || sx - r > lw || sy - r > lh) continue;
      const g = lctx.createRadialGradient(sx, sy, Math.max(0.5, r * 0.08), sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,0.92)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(sx, sy, r, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.restore();

    // Draw ambient shadow overlay across exact full CSS viewport
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.canvas, 0, 0, lw, lh, 0, 0, viewWidth, viewHeight);

    // Step B: Additive colored night glows (lanterns, windows, 5-path empire neons!)
    ctx.globalCompositeOperation = 'lighter';
    const glowScale = Math.min(1, visual.nightIntensity * 1.4);
    for (const lt of lights) {
      const sx = (lt.x - state.camX) * zoom + viewWidth / 2;
      const sy = (lt.y - state.camY) * zoom + viewHeight / 2;
      const r = lt.radius * zoom * 0.65;
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(r) || r <= 3) continue;
      if (sx + r < 0 || sy + r < 0 || sx - r > viewWidth || sy - r > viewHeight) continue;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
      g.addColorStop(0, lt.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = lt.alpha * glowScale;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
