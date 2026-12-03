import { DOCTRINES } from '../data/doctrines';
import { getFacilityWorldPos } from '../sim/facilityPos';
import {
  isTileUnlocked,
  TILE_SIZE,
  tileToWorldCenter,
  tileToWorldTopLeft,
  worldToTile,
} from '../sim/grid';
import { getActiveHeatSources, isSectorVisibleNow } from '../sim/state';
import type { GameState } from '../sim/types';

export interface GroundViewBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

type GroundTextureKey = 'snow' | 'era1' | 'era2' | 'era3' | 'era4' | 'era5' | 'era6';

interface CachedPatternEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  pattern: CanvasPattern | null;
}

const TEX_SIZE = 256;

function hash2i(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise2D(x: number, y: number, period: number, seed: number): number {
  const gx = ((x % period) + period) % period;
  const gy = ((y % period) + period) % period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = gx - x0;
  const fy = gy - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2i(x0, y0, seed);
  const b = hash2i(x1, y0, seed);
  const c = hash2i(x0, y1, seed);
  const d = hash2i(x1, y1, seed);

  const top = a + (b - a) * ux;
  const bot = c + (d - c) * ux;
  return top + (bot - top) * uy;
}

function fbmPeriodic(px: number, py: number, basePeriod: number, seed: number): number {
  const nx = (px / TEX_SIZE) * basePeriod;
  const ny = (py / TEX_SIZE) * basePeriod;
  const n1 = periodicNoise2D(nx, ny, basePeriod, seed);
  const n2 = periodicNoise2D(nx * 2, ny * 2, basePeriod * 2, seed + 17);
  const n3 = periodicNoise2D(nx * 4, ny * 4, basePeriod * 4, seed + 53);
  return n1 * 0.56 + n2 * 0.30 + n3 * 0.14;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function getEraTextureKey(hqLevel: number): GroundTextureKey {
  if (hqLevel >= 6) return 'era6';
  if (hqLevel >= 5) return 'era5';
  if (hqLevel >= 4) return 'era4';
  if (hqLevel >= 3) return 'era3';
  if (hqLevel >= 2) return 'era2';
  return 'era1';
}

function getEraFallbackBaseColor(hqLevel: number): string {
  if (hqLevel >= 6) return '#ded5be';
  if (hqLevel >= 5) return '#bcc1ca';
  if (hqLevel >= 4) return '#a86a54';
  if (hqLevel >= 3) return '#9c9489';
  if (hqLevel >= 2) return '#cdb895';
  return '#b8966d';
}

/**
 * Generates a seamless 256x256 realistic procedural miniature-diorama ground texture.
 * Lightweight (~256 KB) and regeneratable on demand so mobile Chrome can never leave a blank ground.
 */
function createProceduralTextureCanvas(key: GroundTextureKey): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
  const data = img.data;

  if (key === 'snow') {
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        // Diagonal wind-swept snow ripples (sastrugi) + soft rolling tundra height
        const u = (x + y * 0.5) % TEX_SIZE;
        const v = (y * 1.0) % TEX_SIZE;
        const drift = fbmPeriodic(x, y, 4, 101);
        const ripple = periodicNoise2D((u / TEX_SIZE) * 8, (v / TEX_SIZE) * 16, 16, 211);
        const grain = hash2i(x, y, 307);
        const shade = drift * 0.62 + ripple * 0.30 + grain * 0.08;

        // Sunlit warm-white snow crests -> cool glacial blue troughs
        let r = 205 + shade * 42;
        let g = 223 + shade * 28;
        let b = 240 + shade * 15;

        // Subtle sparkling ice crystal glints
        if (grain > 0.986 && shade > 0.52) {
          r += 16;
          g += 14;
          b += 10;
        }
        const idx = (y * TEX_SIZE + x) * 4;
        data[idx] = clampByte(r);
        data[idx + 1] = clampByte(g);
        data[idx + 2] = clampByte(b);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Subtle organic snow drift highlight streaks (tiled seamlessly by wrapping)
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const sx = hash2i(i, 1, 409) * TEX_SIZE;
      const sy = hash2i(i, 2, 409) * TEX_SIZE;
      const rx = 24 + hash2i(i, 3, 409) * 34;
      const ry = 7 + hash2i(i, 4, 409) * 10;
      for (const ox of [-TEX_SIZE, 0, TEX_SIZE]) {
        for (const oy of [-TEX_SIZE, 0, TEX_SIZE]) {
          if (sx + ox + rx < 0 || sx + ox - rx > TEX_SIZE || sy + oy + ry < 0 || sy + oy - ry > TEX_SIZE) continue;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
          ctx.beginPath();
          ctx.ellipse(sx + ox, sy + oy - 2, rx, ry * 0.72, -0.22, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(148, 180, 214, 0.16)';
          ctx.beginPath();
          ctx.ellipse(sx + ox + 2, sy + oy + 3, rx * 0.92, ry * 0.65, -0.22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    return canvas;
  }

  if (key === 'era1') {
    // Era 1: Compacted frost-thawed earth, organic loam mottling, pebbles & winter straw/moss
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const mottle = fbmPeriodic(x, y, 6, 503);
        const fine = fbmPeriodic(x, y, 16, 541);
        const grit = hash2i(x, y, 577);
        const h = mottle * 0.60 + fine * 0.26 + grit * 0.14;

        // Warm ochre-brown packed earth with damp loamy hollows
        const r = 148 + h * 64;
        const g = 114 + h * 54;
        const b = 78 + h * 40;
        const idx = (y * TEX_SIZE + x) * 4;
        data[idx] = clampByte(r);
        data[idx + 1] = clampByte(g);
        data[idx + 2] = clampByte(b);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Subtle organic damp earth patches + dry winter moss tufts + river pebbles
    for (let i = 0; i < 18; i++) {
      const px = hash2i(i, 1, 613) * TEX_SIZE;
      const py = hash2i(i, 2, 613) * TEX_SIZE;
      const rad = 10 + hash2i(i, 3, 613) * 18;
      const isMoss = hash2i(i, 4, 613) > 0.72;
      for (const ox of [-TEX_SIZE, 0, TEX_SIZE]) {
        for (const oy of [-TEX_SIZE, 0, TEX_SIZE]) {
          if (px + ox + rad < 0 || px + ox - rad > TEX_SIZE || py + oy + rad < 0 || py + oy - rad > TEX_SIZE) continue;
          ctx.fillStyle = isMoss ? 'rgba(101, 118, 72, 0.16)' : 'rgba(92, 62, 34, 0.12)';
          ctx.beginPath();
          ctx.ellipse(px + ox, py + oy, rad, rad * 0.65, hash2i(i, 5, 613) * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Scattered natural river pebbles & woodchips
    for (let i = 0; i < 64; i++) {
      const px = hash2i(i, 1, 647) * TEX_SIZE;
      const py = hash2i(i, 2, 647) * TEX_SIZE;
      const rw = 1.6 + hash2i(i, 3, 647) * 3.2;
      const rh = 1.1 + hash2i(i, 4, 647) * 2.1;
      const tone = hash2i(i, 5, 647);
      const col = tone > 0.65 ? '#c6beb0' : tone > 0.35 ? '#968a7a' : '#736556';
      ctx.fillStyle = 'rgba(42, 28, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(px + 0.8, py + 1.0, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(px, py, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 248, 232, 0.32)';
      ctx.fillRect(px - rw * 0.4, py - rh * 0.5, rw * 0.6, 0.9);
    }
    return canvas;
  }

  if (key === 'era2') {
    // Era 2: Ancient travertine flagstones & packed sandy mortar (Yayoi + Roman Agora plaza)
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const grain = fbmPeriodic(x, y, 12, 701);
        const speck = hash2i(x, y, 719);
        const h = grain * 0.78 + speck * 0.22;
        const r = 178 + h * 42;
        const g = 156 + h * 38;
        const b = 122 + h * 32;
        const idx = (y * TEX_SIZE + x) * 4;
        data[idx] = clampByte(r);
        data[idx + 1] = clampByte(g);
        data[idx + 2] = clampByte(b);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Hand-cut irregular warm limestone flagstones in 8 courses
    const rows = 8;
    const rowH = TEX_SIZE / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = (r % 2) * 20;
      const cols = 6;
      const colW = TEX_SIZE / cols;
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + offset;
        const seedIdx = ((c % cols) + cols) % cols;
        const v = hash2i(seedIdx, r, 733);
        const tintR = 205 + Math.round((v - 0.5) * 26);
        const tintG = 186 + Math.round((v - 0.5) * 24);
        const tintB = 150 + Math.round((v - 0.5) * 20);

        // Mortar crevice shadow
        ctx.fillStyle = 'rgba(84, 66, 44, 0.34)';
        ctx.fillRect(x, y, colW, rowH);

        // Flagstone body
        ctx.fillStyle = `rgba(${tintR}, ${tintG}, ${tintB}, 0.72)`;
        ctx.fillRect(x + 1.6, y + 1.6, colW - 3.2, rowH - 3.2);

        // Sunlit north/west stone bevel
        ctx.fillStyle = 'rgba(255, 248, 232, 0.28)';
        ctx.fillRect(x + 2, y + 2, colW - 4, 2.2);
        ctx.fillRect(x + 2, y + 2, 2.0, rowH - 4);

        // Shadowed south/east bevel
        ctx.fillStyle = 'rgba(92, 68, 42, 0.22)';
        ctx.fillRect(x + 2, y + rowH - 3.6, colW - 4, 2.0);
        ctx.fillRect(x + colW - 3.6, y + 2, 2.0, rowH - 4);

        // Occasional weathered moss tuft in stone joint
        if (v > 0.82) {
          ctx.fillStyle = 'rgba(98, 122, 74, 0.30)';
          ctx.beginPath();
          ctx.arc(x + 2, y + rowH - 2, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return canvas;
  }

  if (key === 'era3') {
    // Era 3: Medieval hand-laid cobblestone courtyard
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const grain = fbmPeriodic(x, y, 16, 809);
        const h = grain * 0.8 + hash2i(x, y, 821) * 0.2;
        const v = 98 + h * 36;
        const idx = (y * TEX_SIZE + x) * 4;
        data[idx] = clampByte(v + 4);
        data[idx + 1] = clampByte(v);
        data[idx + 2] = clampByte(v - 6);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const rows = 16;
    const rowH = TEX_SIZE / rows;
    const cols = 12;
    const colW = TEX_SIZE / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const sc = ((c % cols) + cols) % cols;
        const v = hash2i(sc, r, 853);
        const x = c * colW + offset;
        const base = 148 + Math.round((v - 0.5) * 34);
        const warm = hash2i(sc, r, 863) > 0.5 ? 6 : -4;
        const rw = colW - 2.6;
        const rh = rowH - 2.4;

        ctx.fillStyle = `rgb(${clampByte(base + warm)}, ${clampByte(base)}, ${clampByte(base - 8 - warm * 0.5)})`;
        ctx.beginPath();
        ctx.roundRect(x + 1.3, y + 1.2, rw, rh, 3.5);
        ctx.fill();

        // Top cobblestone highlight
        ctx.fillStyle = 'rgba(255, 252, 244, 0.24)';
        ctx.fillRect(x + 3.2, y + 2.2, rw - 3.8, 2.0);
        // Bottom cobblestone shadow
        ctx.fillStyle = 'rgba(40, 34, 28, 0.24)';
        ctx.fillRect(x + 2.6, y + rh - 0.8, rw - 2.4, 1.8);
      }
    }
    return canvas;
  }

  if (key === 'era4') {
    // Era 4: Meiji/Victorian weathered terracotta brick & dressed granite courtyard
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const grain = fbmPeriodic(x, y, 16, 907);
        const v = 96 + grain * 30;
        const idx = (y * TEX_SIZE + x) * 4;
        data[idx] = clampByte(v + 8);
        data[idx + 1] = clampByte(v - 2);
        data[idx + 2] = clampByte(v - 8);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const rows = 16;
    const rowH = TEX_SIZE / rows;
    const cols = 8;
    const colW = TEX_SIZE / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const sc = ((c % cols) + cols) % cols;
        const v = hash2i(sc, r, 929);
        const x = c * colW + offset;
        // Blend warm terracotta brick with occasional granite accent courses
        const isGraniteBand = r % 8 === 0;
        const br = isGraniteBand ? 148 + (v - 0.5) * 20 : 168 + (v - 0.5) * 32;
        const bg = isGraniteBand ? 146 + (v - 0.5) * 18 : 112 + (v - 0.5) * 22;
        const bb = isGraniteBand ? 144 + (v - 0.5) * 18 : 92 + (v - 0.5) * 18;

        ctx.fillStyle = `rgba(${clampByte(br)}, ${clampByte(bg)}, ${clampByte(bb)}, 0.88)`;
        ctx.fillRect(x + 1.2, y + 1.2, colW - 2.4, rowH - 2.4);

        ctx.fillStyle = 'rgba(255, 240, 224, 0.22)';
        ctx.fillRect(x + 1.5, y + 1.5, colW - 3, 1.8);
        ctx.fillStyle = 'rgba(48, 28, 20, 0.22)';
        ctx.fillRect(x + 1.5, y + rowH - 2.8, colW - 3, 1.6);
      }
    }
    return canvas;
  }

  if (key === 'era5') {
    // Era 5: Modern architectural honed granite & aggregate concrete plaza slabs
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const macro = fbmPeriodic(x, y, 8, 1009);
        const aggregate = hash2i(x, y, 1021);
        const h = macro * 0.72 + aggregate * 0.28;
        const v = 166 + h * 36;
        const idx = (y * TEX_SIZE + x) * 4;
        data[idx] = clampByte(v - 2);
        data[idx + 1] = clampByte(v + 1);
        data[idx + 2] = clampByte(v + 8);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Clean ashlar architectural stone slabs (64x32 staggered)
    const rows = 8;
    const rowH = TEX_SIZE / rows;
    const cols = 4;
    const colW = TEX_SIZE / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const sc = ((c % cols) + cols) % cols;
        const v = hash2i(sc, r, 1039);
        const x = c * colW + offset;
        const delta = Math.round((v - 0.5) * 18);
        ctx.fillStyle = delta >= 0 ? `rgba(255, 255, 255, ${delta * 0.008})` : `rgba(30, 41, 59, ${-delta * 0.008})`;
        ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);

        // Crisp hairline expansion joint
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.30)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, colW - 1, rowH - 1);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
        ctx.fillRect(x + 1.5, y + 1.5, colW - 3, 1.5);
      }
    }
    return canvas;
  }

  // Era 6: Near-future polished ivory-gold marble & brushed titanium architectural deck
  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const vein = fbmPeriodic(x + y * 0.35, y, 6, 1103);
      const brushed = periodicNoise2D((x / TEX_SIZE) * 32, (y / TEX_SIZE) * 4, 32, 1117);
      const h = vein * 0.72 + brushed * 0.28;
      const r = 206 + h * 36;
      const g = 196 + h * 34;
      const b = 172 + h * 28;
      const idx = (y * TEX_SIZE + x) * 4;
      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const step = 64;
  for (let gy = 0; gy < TEX_SIZE; gy += step) {
    for (let gx = 0; gx < TEX_SIZE; gx += step) {
      // Subtle titanium panel inlay seam
      ctx.strokeStyle = 'rgba(120, 98, 62, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(gx + 0.6, gy + 0.6, step - 1.2, step - 1.2);
      // Warm champagne sheen top edge
      ctx.fillStyle = 'rgba(255, 252, 240, 0.34)';
      ctx.fillRect(gx + 2, gy + 2, step - 4, 2);
      // Corner gold/cyan energy node pin
      ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
      ctx.fillRect(gx + 3, gy + 3, 3, 3);
    }
  }
  return canvas;
}

export class GroundCache {
  private readonly patterns = new Map<GroundTextureKey, CachedPatternEntry>();

  /** Drops all cached small texture canvases so they regenerate cleanly after GPU/context recovery. */
  public invalidate(): void {
    this.patterns.clear();
  }

  private getPattern(
    targetCtx: CanvasRenderingContext2D,
    key: GroundTextureKey
  ): CanvasPattern | null {
    const existing = this.patterns.get(key);
    if (existing) {
      const lost =
        existing.canvas.width === 0 ||
        existing.canvas.height === 0 ||
        (typeof existing.ctx?.isContextLost === 'function' && existing.ctx.isContextLost());
      if (!lost && existing.pattern) {
        return existing.pattern;
      }
      this.patterns.delete(key);
    }

    const canvas = createProceduralTextureCanvas(key);
    if (!canvas) return null;
    const pctx = canvas.getContext('2d');
    const pattern = typeof targetCtx.createPattern === 'function'
      ? targetCtx.createPattern(canvas, 'repeat')
      : null;
    this.patterns.set(key, { canvas, ctx: pctx, pattern });
    return pattern;
  }

  /**
   * Renders realistic, viewport-culled 2.5D terrain directly to the active canvas using
   * lightweight seamless 256x256 procedural textures. Eliminates the legacy 2000x1500
   * offscreen canvas that mobile Chrome could evict into a blank solid-blue screen.
   */
  public draw(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    viewBounds?: GroundViewBounds
  ): void {
    const { worldWidth, worldHeight } = state.stage;
    const grid = state.grid;
    const { origin } = grid;
    const domPath = state.empire.dominantPath;
    const domDef = domPath ? DOCTRINES[domPath] : null;

    // Clear dirty flag so simulation code stays consistent
    if (state.groundCacheDirty) {
      state.groundCacheDirty = false;
    }

    // Clamp visible world bounds (with generous padding for overhangs, walls & drifts)
    const pad = TILE_SIZE * 2;
    const minX = viewBounds ? Math.max(-pad, viewBounds.minX - pad) : 0;
    const minY = viewBounds ? Math.max(-pad, viewBounds.minY - pad) : 0;
    const maxX = viewBounds ? Math.min(worldWidth + pad, viewBounds.maxX + pad) : worldWidth;
    const maxY = viewBounds ? Math.min(worldHeight + pad, viewBounds.maxY + pad) : worldHeight;

    const minTx = Math.max(0, Math.floor((minX - origin.originX) / TILE_SIZE) - 1);
    const maxTx = Math.min(origin.cols - 1, Math.ceil((maxX - origin.originX) / TILE_SIZE) + 1);
    const minTy = Math.max(0, Math.floor((minY - origin.originY) / TILE_SIZE) - 1);
    const maxTy = Math.min(origin.rows - 1, Math.ceil((maxY - origin.originY) / TILE_SIZE) + 1);

    // 1. Seamless Wind-Swept Winter Snowfield (solid fallback + procedural snow texture)
    ctx.fillStyle = '#d4e6f6';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

    const snowPattern = this.getPattern(ctx, 'snow');
    if (snowPattern) {
      ctx.fillStyle = snowPattern;
      ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    }

    // 2. Natural Sculpted Outer Snowdrifts & Subtle Tundra Details (no sterile grid!)
    this.drawOuterTundraDetails(ctx, state, minTx, maxTx, minTy, maxTy);

    // 3. 2.5D Raised Textured Terrace Embankments along outer south edges of unlocked turf
    const SLAB_DEPTH = 13;
    const cliffBase =
      state.hqLevel >= 6
        ? '#785a28'
        : state.hqLevel >= 5
        ? '#475569'
        : state.hqLevel >= 4
        ? '#6b3b2c'
        : state.hqLevel >= 3
        ? '#57534e'
        : state.hqLevel >= 2
        ? '#78614a'
        : '#69442a';
    const cliffTop =
      state.hqLevel >= 6
        ? '#b89448'
        : state.hqLevel >= 5
        ? '#64748b'
        : state.hqLevel >= 4
        ? '#8c513e'
        : state.hqLevel >= 3
        ? '#78716c'
        : state.hqLevel >= 2
        ? '#9c8367'
        : '#8c5e3a';

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isTileUnlocked(grid, tx, ty)) continue;
        if (isTileUnlocked(grid, tx, ty + 1)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);

        // Soft cast ground shadow onto snow below
        ctx.fillStyle = 'rgba(22, 42, 68, 0.24)';
        ctx.fillRect(x + 2, y + TILE_SIZE + SLAB_DEPTH - 2, TILE_SIZE, 9);

        // Textured stone/earth retaining embankment front face
        ctx.fillStyle = cliffBase;
        ctx.fillRect(x, y + TILE_SIZE, TILE_SIZE, SLAB_DEPTH);
        ctx.fillStyle = cliffTop;
        ctx.fillRect(x, y + TILE_SIZE, TILE_SIZE, 3.5);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.fillRect(x, y + TILE_SIZE + SLAB_DEPTH - 2.5, TILE_SIZE, 2.5);

        // Individual retaining stones / timber vertical posts along embankment
        for (let i = 0; i < 4; i++) {
          const sx = x + i * 16;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
          ctx.fillRect(sx + 1, y + TILE_SIZE + 3, 14, SLAB_DEPTH - 5);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
          ctx.fillRect(sx, y + TILE_SIZE + 2, 1.2, SLAB_DEPTH - 3);
        }

        // Drifted snow lip hugging the foot of the embankment
        ctx.fillStyle = 'rgba(238, 247, 255, 0.65)';
        ctx.beginPath();
        ctx.ellipse(x + TILE_SIZE * 0.5, y + TILE_SIZE + SLAB_DEPTH + 1, TILE_SIZE * 0.46, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Seamless Realistic Era Ground Surface across unlocked territory
    const eraKey = getEraTextureKey(state.hqLevel);
    const eraPattern = this.getPattern(ctx, eraKey);
    const fallbackBase = getEraFallbackBaseColor(state.hqLevel);

    ctx.save();
    ctx.beginPath();
    let unlockedVisibleCount = 0;
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isTileUnlocked(grid, tx, ty)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);
        ctx.rect(x, y, TILE_SIZE, TILE_SIZE);
        unlockedVisibleCount++;
      }
    }
    if (unlockedVisibleCount > 0) {
      // Solid base first so it can never be transparent, then seamless Era texture on top
      ctx.fillStyle = fallbackBase;
      ctx.fill();
      if (eraPattern) {
        ctx.fillStyle = eraPattern;
        ctx.fill();
      }
    }
    ctx.restore();

    // 5. Organic Ground Dapples & Natural Perimeter Snow-Melt Blending (zero artificial square seams!)
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isTileUnlocked(grid, tx, ty)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);
        const h = hash2i(tx, ty, 1217);

        // Soft organic dappled earth/stone weathering (never hard tile-aligned squares!)
        if (h > 0.58 || h < 0.34) {
          const cx = x + 16 + hash2i(tx, ty, 1223) * 32;
          const cy = y + 16 + hash2i(tx, ty, 1229) * 32;
          const rad = 28 + hash2i(tx, ty, 1231) * 26;
          const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
          if (h > 0.58) {
            g.addColorStop(0, `rgba(255, 248, 232, ${((h - 0.58) * 0.16).toFixed(3)})`);
            g.addColorStop(1, 'rgba(255, 248, 232, 0)');
          } else {
            g.addColorStop(0, `rgba(48, 34, 20, ${((0.34 - h) * 0.18).toFixed(3)})`);
            g.addColorStop(1, 'rgba(48, 34, 20, 0)');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Natural frost-dusted curbing & ambient occlusion along perimeter edges
        const openN = !isTileUnlocked(grid, tx, ty - 1);
        const openS = !isTileUnlocked(grid, tx, ty + 1);
        const openW = !isTileUnlocked(grid, tx - 1, ty);
        const openE = !isTileUnlocked(grid, tx + 1, ty);

        if (openN) {
          ctx.fillStyle = 'rgba(232, 244, 255, 0.32)';
          ctx.fillRect(x, y, TILE_SIZE, 5);
          ctx.fillStyle = 'rgba(60, 42, 24, 0.14)';
          ctx.fillRect(x, y + 5, TILE_SIZE, 3);
        }
        if (openS) {
          ctx.fillStyle = 'rgba(42, 28, 16, 0.18)';
          ctx.fillRect(x, y + TILE_SIZE - 5, TILE_SIZE, 5);
        }
        if (openW) {
          ctx.fillStyle = 'rgba(232, 244, 255, 0.24)';
          ctx.fillRect(x, y, 5, TILE_SIZE);
        }
        if (openE) {
          ctx.fillStyle = 'rgba(42, 28, 16, 0.14)';
          ctx.fillRect(x + TILE_SIZE - 5, y, 5, TILE_SIZE);
        }
      }
    }

    // 6. Smooth Organic Warm Hearth Glow & Thawed Soil around active heat sources (Bonfire / HQ)
    const heatSources = getActiveHeatSources(state);
    ctx.save();
    for (const src of heatSources) {
      if (src.intensity <= 0.05 || src.radiusTiles <= 0) continue;
      const center = tileToWorldCenter(origin, src.tx, src.ty);
      const radiusPx = src.radiusTiles * TILE_SIZE * 0.92;
      if (
        center.x + radiusPx < minX ||
        center.x - radiusPx > maxX ||
        center.y + radiusPx < minY ||
        center.y - radiusPx > maxY
      ) {
        continue;
      }
      const grad = ctx.createRadialGradient(center.x, center.y, 12, center.x, center.y, radiusPx);
      const peakAlpha = Math.min(0.28, 0.24 * src.intensity);
      grad.addColorStop(0, `rgba(251, 146, 60, ${peakAlpha.toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(245, 158, 11, ${(peakAlpha * 0.42).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radiusPx, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 7. Cleared obstacle natural thawed dirt patches (organic rounded earth, not square blocks!)
    for (const obs of state.obstacles) {
      if (!obs.cleared) continue;
      if (obs.x + 40 < minX || obs.x - 40 > maxX || obs.y + 40 < minY || obs.y - 40 > maxY) continue;
      const g = ctx.createRadialGradient(obs.x, obs.y, 4, obs.x, obs.y, 32);
      g.addColorStop(0, 'rgba(156, 124, 88, 0.48)');
      g.addColorStop(0.7, 'rgba(182, 154, 118, 0.22)');
      g.addColorStop(1, 'rgba(182, 154, 118, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, 32, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Natural Era-Evolving Orthogonal Pathways (plank boardwalk -> flagstone -> cobble -> brick/urban)
    this.drawOrthogonalGridRoads(ctx, state, domDef?.pavingColor);

    // 9. 2.5D Fortress Perimeter Palisade Walls, Ramparts & Corner Torch Towers
    this.drawFortressPerimeterWalls(ctx, state, minTx, maxTx, minTy, maxTy, domDef?.themeColor);

    // 10. Tactile Frontier Expansion Markers (wooden boundary stakes + frosted rope border)
    ctx.save();
    for (const sector of grid.sectors) {
      if (!isSectorVisibleNow(state, sector)) continue;
      const topLeft = tileToWorldTopLeft(origin, sector.rect.tx, sector.rect.ty);
      const sw = sector.rect.w * TILE_SIZE;
      const sh = sector.rect.h * TILE_SIZE;
      if (
        topLeft.x + sw < minX ||
        topLeft.x > maxX ||
        topLeft.y + sh < minY ||
        topLeft.y > maxY
      ) {
        continue;
      }

      // Soft frosted highlight tint
      ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.fillRect(topLeft.x + 4, topLeft.y + 4, sw - 8, sh - 8);

      // Tactile survey rope line
      ctx.strokeStyle = 'rgba(14, 116, 144, 0.48)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.strokeRect(topLeft.x + 4, topLeft.y + 4, sw - 8, sh - 8);
      ctx.setLineDash([]);

      // Four corner wooden survey stakes with warm cloth pennants
      const corners: ReadonlyArray<readonly [number, number]> = [
        [topLeft.x + 5, topLeft.y + 5],
        [topLeft.x + sw - 5, topLeft.y + 5],
        [topLeft.x + 5, topLeft.y + sh - 5],
        [topLeft.x + sw - 5, topLeft.y + sh - 5],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.beginPath();
        ctx.ellipse(cx + 1, cy + 2, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#784621';
        ctx.fillRect(cx - 2, cy - 9, 4, 11);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(cx + 2, cy - 9);
        ctx.lineTo(cx + 9, cy - 6.5);
        ctx.lineTo(cx + 2, cy - 4);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Draws subtle sculpted snowdrifts, buried winter pebbles & frost-dusted sedge outside unlocked territory. */
  private drawOuterTundraDetails(
    ctx: CanvasRenderingContext2D,
    state: Readonly<GameState>,
    minTx: number,
    maxTx: number,
    minTy: number,
    maxTy: number
  ): void {
    const { grid } = state;
    const { origin } = grid;

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (isTileUnlocked(grid, tx, ty)) continue;
        const h = hash2i(tx, ty, 1301);
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);

        // Soft feathered wind-blown snowdrift mound every ~5th snow tile
        if (h < 0.20) {
          const cx = x + hash2i(tx, ty, 1307) * 26 + 18;
          const cy = y + hash2i(tx, ty, 1319) * 24 + 20;
          const rx = 26 + hash2i(tx, ty, 1327) * 22;
          const ry = 10 + hash2i(tx, ty, 1361) * 9;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-0.18);
          ctx.scale(1, ry / rx);

          const shadowG = ctx.createRadialGradient(3, 5, 2, 3, 5, rx);
          shadowG.addColorStop(0, 'rgba(148, 178, 210, 0.22)');
          shadowG.addColorStop(0.65, 'rgba(148, 178, 210, 0.08)');
          shadowG.addColorStop(1, 'rgba(148, 178, 210, 0)');
          ctx.fillStyle = shadowG;
          ctx.beginPath();
          ctx.arc(3, 5, rx, 0, Math.PI * 2);
          ctx.fill();

          const crestG = ctx.createRadialGradient(-2, -2, 2, 0, 0, rx * 0.92);
          crestG.addColorStop(0, 'rgba(252, 254, 255, 0.48)');
          crestG.addColorStop(0.6, 'rgba(244, 250, 255, 0.18)');
          crestG.addColorStop(1, 'rgba(244, 250, 255, 0)');
          ctx.fillStyle = crestG;
          ctx.beginPath();
          ctx.arc(0, 0, rx * 0.92, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (h > 0.86) {
          // Tiny exposed frost-dusted stone pebbles or frozen dry winter grass tuft
          const ox = hash2i(tx, ty, 1409) * 38 + 13;
          const oy = hash2i(tx, ty, 1423) * 38 + 13;
          if (h > 0.93) {
            // Two small snow-dusted pebbles
            ctx.fillStyle = 'rgba(71, 85, 105, 0.34)';
            ctx.beginPath();
            ctx.ellipse(x + ox, y + oy, 4.2, 2.5, 0.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(241, 248, 255, 0.7)';
            ctx.beginPath();
            ctx.ellipse(x + ox - 0.8, y + oy - 0.9, 2.4, 1.2, 0.2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Tiny frozen dry reed / pine-needle tuft
            ctx.strokeStyle = 'rgba(118, 108, 88, 0.42)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + ox - 4, y + oy - 6);
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + ox + 1, y + oy - 7);
            ctx.moveTo(x + ox, y + oy);
            ctx.lineTo(x + ox + 5, y + oy - 5);
            ctx.stroke();
          }
        }
      }
    }
  }

  /**
   * Draws realistic orthogonal grid-aligned walkways that evolve across all 6 Historical Eras:
   * Era 1: timber boardwalk planks on trampled earth -> Era 2-3: curbed flagstones/cobbles ->
   * Era 4-5: curbed brick/slate avenue -> Era 6: luminous neo-marble promenade.
   */
  private drawOrthogonalGridRoads(
    ctx: CanvasRenderingContext2D,
    state: Readonly<GameState>,
    pavingColor?: string
  ): void {
    const { origin } = state.grid;
    const hqCenter = tileToWorldCenter(origin, origin.hqTileX, origin.hqTileY);
    const era = state.hqLevel;

    const drawRoadSegment = (x1: number, y1: number, x2: number, y2: number): void => {
      const horiz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      const halfW = 10;

      // Soft trampled dirt / curb shadow shoulder
      ctx.fillStyle = era >= 5 ? 'rgba(30, 41, 59, 0.26)' : 'rgba(69, 41, 18, 0.28)';
      if (horiz) {
        ctx.fillRect(minX - halfW - 2, y1 - halfW - 1, maxX - minX + (halfW + 2) * 2, (halfW + 2) * 2);
      } else {
        ctx.fillRect(x1 - halfW - 2, minY - halfW - 1, (halfW + 2) * 2, maxY - minY + (halfW + 2) * 2);
      }

      // Main road bed
      const baseBed =
        era >= 6
          ? '#d6ccb4'
          : era >= 5
          ? '#64748b'
          : era >= 4
          ? '#8a5a47'
          : era >= 2
          ? '#b8a992'
          : '#9c7144';
      ctx.fillStyle = baseBed;
      if (horiz) {
        ctx.fillRect(minX - halfW, y1 - halfW, maxX - minX + halfW * 2, halfW * 2);
      } else {
        ctx.fillRect(x1 - halfW, minY - halfW, halfW * 2, maxY - minY + halfW * 2);
      }

      // Subtle doctrine carpet / trim tint if chosen (never overpowering stone texture)
      if (pavingColor) {
        ctx.fillStyle = `${pavingColor}44`;
        if (horiz) {
          ctx.fillRect(minX - halfW + 2, y1 - halfW + 3, maxX - minX + (halfW - 2) * 2, (halfW - 3) * 2);
        } else {
          ctx.fillRect(x1 - halfW + 3, minY - halfW + 2, (halfW - 3) * 2, maxY - minY + (halfW - 2) * 2);
        }
      }

      // Individual planks (Era 1) or dressed flagstones / curb stones (Era 2+)
      if (horiz) {
        // North/south dressed curb edges
        ctx.fillStyle = era >= 6 ? '#f8fafc' : era >= 2 ? 'rgba(241, 236, 224, 0.45)' : 'rgba(69, 39, 16, 0.42)';
        ctx.fillRect(minX - halfW, y1 - halfW, maxX - minX + halfW * 2, 2);
        ctx.fillStyle = 'rgba(30, 20, 12, 0.32)';
        ctx.fillRect(minX - halfW, y1 + halfW - 2, maxX - minX + halfW * 2, 2);

        const step = era === 1 ? 10 : 14;
        for (let px = minX - halfW + 2; px <= maxX + halfW - 4; px += step) {
          const shade = hash2i(Math.floor(px), Math.floor(y1), 1511);
          ctx.fillStyle =
            shade > 0.5 ? 'rgba(255, 248, 232, 0.22)' : 'rgba(42, 28, 16, 0.16)';
          ctx.fillRect(px + 1, y1 - halfW + 2.5, step - 3, halfW * 2 - 5);
          ctx.fillStyle = 'rgba(42, 28, 16, 0.26)';
          ctx.fillRect(px, y1 - halfW + 2, 1.2, halfW * 2 - 4);
        }
      } else {
        ctx.fillStyle = era >= 6 ? '#f8fafc' : era >= 2 ? 'rgba(241, 236, 224, 0.45)' : 'rgba(69, 39, 16, 0.42)';
        ctx.fillRect(x1 - halfW, minY - halfW, 2, maxY - minY + halfW * 2);
        ctx.fillStyle = 'rgba(30, 20, 12, 0.32)';
        ctx.fillRect(x1 + halfW - 2, minY - halfW, 2, maxY - minY + halfW * 2);

        const step = era === 1 ? 10 : 14;
        for (let py = minY - halfW + 2; py <= maxY + halfW - 4; py += step) {
          const shade = hash2i(Math.floor(x1), Math.floor(py), 1523);
          ctx.fillStyle =
            shade > 0.5 ? 'rgba(255, 248, 232, 0.22)' : 'rgba(42, 28, 16, 0.16)';
          ctx.fillRect(x1 - halfW + 2.5, py + 1, halfW * 2 - 5, step - 3);
          ctx.fillStyle = 'rgba(42, 28, 16, 0.26)';
          ctx.fillRect(x1 - halfW + 2, py, halfW * 2 - 4, 1.2);
        }
      }
    };

    ctx.save();
    for (const def of state.stage.facilities) {
      if (!state.facilities[def.id].built) continue;
      const pos = getFacilityWorldPos(state, def);
      const facTile = worldToTile(origin, pos.padX, pos.padY);
      const facCenter = tileToWorldCenter(origin, facTile.tx, facTile.ty);
      const elbowX = facCenter.x;
      const elbowY = hqCenter.y;
      if (Math.abs(elbowX - hqCenter.x) > 4) {
        drawRoadSegment(hqCenter.x, hqCenter.y, elbowX, elbowY);
      }
      if (Math.abs(facCenter.y - elbowY) > 4) {
        drawRoadSegment(elbowX, elbowY, facCenter.x, facCenter.y);
      }
    }
    ctx.restore();
  }

  /**
   * Draws 2.5D Fortress Palisade Walls (Era 1 Bark-Shaded Timber Logs -> Era 2-3 Dressed Stone Ramparts
   * -> Era 4-6 Armored Steel/Neon Walls) along the outer boundaries of visible unlocked territory.
   */
  private drawFortressPerimeterWalls(
    ctx: CanvasRenderingContext2D,
    state: Readonly<GameState>,
    minTx: number,
    maxTx: number,
    minTy: number,
    maxTy: number,
    doctrineTheme?: string
  ): void {
    const grid = state.grid;
    const { origin } = grid;
    const isModern = state.hqLevel >= 4;
    const isStone = state.hqLevel >= 2 || state.primitive.bonfireLevel >= 3;

    const wallMain = isModern ? '#3b485b' : isStone ? '#787e88' : '#7a4b25';
    const wallTop = isModern ? doctrineTheme ?? '#38bdf8' : isStone ? '#d1d5db' : '#b87a3d';
    const wallDark = isModern ? '#111827' : isStone ? '#3f4550' : '#43220c';

    const cornerPosts = new Map<string, { x: number; y: number }>();

    const isCardinalGate = (tx: number, ty: number, dir: 'N' | 'S' | 'W' | 'E'): boolean => {
      if ((dir === 'N' || dir === 'S') && tx === origin.hqTileX) return true;
      if ((dir === 'W' || dir === 'E') && ty === origin.hqTileY) return true;
      return false;
    };

    const drawHorizontalWall = (x: number, y: number, isGate: boolean): void => {
      if (isGate) {
        this.drawGatePost(ctx, x + 5, y, wallMain, wallTop, wallDark, isModern);
        this.drawGatePost(ctx, x + TILE_SIZE - 5, y, wallMain, wallTop, wallDark, isModern);
        return;
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.fillRect(x, y + 2, TILE_SIZE, 5);

      if (!isModern && !isStone) {
        // Era 1 Bark-Shaded Sharpened Timber Palisade Logs
        const logCount = 6;
        const logW = TILE_SIZE / logCount;
        for (let i = 0; i < logCount; i++) {
          const lx = x + i * logW;
          const darkBark = i % 2 === 0 ? '#784822' : '#653a19';
          ctx.fillStyle = darkBark;
          ctx.fillRect(lx + 0.8, y - 13, logW - 1.4, 16);
          // Cylindrical sunlit bark highlight on left side of each log
          ctx.fillStyle = 'rgba(218, 162, 102, 0.34)';
          ctx.fillRect(lx + 1.6, y - 13, 2.2, 15);
          // Sharpened chisel tip
          ctx.fillStyle = '#c88c4b';
          ctx.beginPath();
          ctx.moveTo(lx + 0.8, y - 13);
          ctx.lineTo(lx + logW * 0.5, y - 18.5);
          ctx.lineTo(lx + logW - 0.6, y - 13);
          ctx.closePath();
          ctx.fill();
        }
        // Lashed crossbeam & rope bindings
        ctx.fillStyle = wallDark;
        ctx.fillRect(x, y - 7, TILE_SIZE, 3.5);
        ctx.fillStyle = '#a86934';
        ctx.fillRect(x, y - 7, TILE_SIZE, 1.3);
      } else {
        // Dressed Masonry Stone / Armored Steel Rampart with Crenellations
        ctx.fillStyle = wallMain;
        ctx.fillRect(x, y - 13, TILE_SIZE, 16);
        // Stone course mortar lines
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.fillRect(x, y - 6, TILE_SIZE, 1);
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(x + i * 16 + 8, y - 12, 1, 6);
          ctx.fillRect(x + i * 16, y - 5, 1, 6);
        }
        ctx.fillStyle = wallDark;
        ctx.fillRect(x, y - 1, TILE_SIZE, 4);
        // Crenellation merlons
        for (let i = 0; i < 4; i++) {
          const mx = x + i * 16 + 2;
          ctx.fillStyle = wallMain;
          ctx.fillRect(mx, y - 18, 11, 6);
          ctx.fillStyle = wallTop;
          ctx.fillRect(mx, y - 18, 11, 2.2);
        }
        ctx.fillStyle = wallTop;
        ctx.fillRect(x, y - 11, TILE_SIZE, 1.8);
      }
    };

    const drawVerticalWall = (x: number, y: number, isGate: boolean): void => {
      if (isGate) {
        this.drawGatePost(ctx, x, y + 6, wallMain, wallTop, wallDark, isModern);
        this.drawGatePost(ctx, x, y + TILE_SIZE - 6, wallMain, wallTop, wallDark, isModern);
        return;
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fillRect(x - 3, y, 10, TILE_SIZE);

      ctx.fillStyle = wallDark;
      ctx.fillRect(x - 5, y, 10, TILE_SIZE);
      ctx.fillStyle = wallMain;
      ctx.fillRect(x - 4, y, 8, TILE_SIZE);
      ctx.fillStyle = wallTop;
      ctx.fillRect(x - 3, y, 2.8, TILE_SIZE);

      ctx.fillStyle = wallDark;
      for (let py = y + 8; py < y + TILE_SIZE; py += 16) {
        ctx.fillRect(x - 5, py, 10, 1.8);
      }
    };

    ctx.save();
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isTileUnlocked(grid, tx, ty)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);
        const openN = !isTileUnlocked(grid, tx, ty - 1);
        const openS = !isTileUnlocked(grid, tx, ty + 1);
        const openW = !isTileUnlocked(grid, tx - 1, ty);
        const openE = !isTileUnlocked(grid, tx + 1, ty);

        if (openN) drawHorizontalWall(x, y + 2, isCardinalGate(tx, ty, 'N'));
        if (openW) drawVerticalWall(x + 2, y, isCardinalGate(tx, ty, 'W'));
        if (openE) drawVerticalWall(x + TILE_SIZE - 2, y, isCardinalGate(tx, ty, 'E'));
        if (openS) drawHorizontalWall(x, y + TILE_SIZE - 1, isCardinalGate(tx, ty, 'S'));

        if (openN && openW) cornerPosts.set(`${tx},${ty}`, { x: x + 2, y: y + 2 });
        if (openN && openE) cornerPosts.set(`${tx + 1},${ty}`, { x: x + TILE_SIZE - 2, y: y + 2 });
        if (openS && openW) cornerPosts.set(`${tx},${ty + 1}`, { x: x + 2, y: y + TILE_SIZE - 1 });
        if (openS && openE) cornerPosts.set(`${tx + 1},${ty + 1}`, { x: x + TILE_SIZE - 2, y: y + TILE_SIZE - 1 });
      }
    }

    for (const pos of cornerPosts.values()) {
      this.drawCornerTorchTower(ctx, pos.x, pos.y, wallMain, wallTop, wallDark, isModern, doctrineTheme);
    }
    ctx.restore();
  }

  private drawGatePost(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    wallMain: string,
    wallTop: string,
    wallDark: string,
    isModern: boolean
  ): void {
    ctx.fillStyle = wallDark;
    ctx.fillRect(x - 6, y - 16, 12, 20);
    ctx.fillStyle = wallMain;
    ctx.fillRect(x - 5, y - 16, 10, 18);
    ctx.fillStyle = wallTop;
    ctx.fillRect(x - 5, y - 18, 10, 4);
    ctx.fillStyle = isModern ? '#38bdf8' : '#fb923c';
    ctx.beginPath();
    ctx.arc(x, y - 20, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawCornerTorchTower(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    wallMain: string,
    wallTop: string,
    wallDark: string,
    isModern: boolean,
    doctrineTheme?: string
  ): void {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = wallDark;
    ctx.fillRect(x - 8, y - 22, 16, 25);
    ctx.fillStyle = wallMain;
    ctx.fillRect(x - 7, y - 22, 14, 23);
    ctx.fillStyle = wallTop;
    ctx.fillRect(x - 9, y - 25, 18, 5);

    const glowCol = isModern ? doctrineTheme ?? '#38bdf8' : '#fb923c';
    ctx.fillStyle = glowCol;
    ctx.beginPath();
    ctx.arc(x, y - 28, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(x, y - 29, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
}
