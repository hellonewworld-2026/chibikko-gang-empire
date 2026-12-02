import { DOCTRINES } from '../data/doctrines';
import {
  computeTileWarmth,
  isTileUnlocked,
  TILE_SIZE,
  tileToWorldCenter,
  tileToWorldTopLeft,
  worldToTile,
} from '../sim/grid';
import { getActiveHeatSources, isSectorVisibleNow } from '../sim/state';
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
    const { worldWidth, worldHeight } = state.stage;
    const grid = state.grid;
    const { origin } = grid;
    const heatSources = getActiveHeatSources(state);
    const domPath = state.empire.dominantPath;
    const domDef = domPath ? DOCTRINES[domPath] : null;

    // 1. Base frozen winter snowfield
    ctx.fillStyle = '#d7e8f8';
    ctx.fillRect(0, 0, worldWidth, worldHeight);

    // Soft sculpted outer snowdrifts
    ctx.fillStyle = '#c8ddf1';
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

    // 2. Render locked snow tiles first (with subtle 2.5D recessed snow-block depth)
    for (let ty = 0; ty < origin.rows; ty++) {
      for (let tx = 0; tx < origin.cols; tx++) {
        if (isTileUnlocked(grid, tx, ty)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);
        const warmth = computeTileWarmth(grid, tx, ty, heatSources);
        const checker = (tx + ty) % 2 === 0;

        // Subtle 2.5D tilted snow tile shading (bright north highlight, cool south shade)
        ctx.fillStyle = checker ? 'rgba(255, 255, 255, 0.24)' : 'rgba(203, 223, 242, 0.22)';
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Top snow highlight & bottom subtle recess shadow for 2.5D tile volume
        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 3);
        ctx.fillStyle = 'rgba(148, 178, 210, 0.22)';
        ctx.fillRect(x + 1, y + TILE_SIZE - 4, TILE_SIZE - 2, 3);

        if (warmth > 0.1) {
          ctx.fillStyle = `rgba(253, 186, 116, ${(warmth * 0.14).toFixed(3)})`;
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        }

        // Crisp square grid line
        ctx.strokeStyle = 'rgba(130, 165, 200, 0.32)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      }
    }

    // 3. Render 2.5D raised diorama slabs for all unlocked tiles
    //    Step 3a: Cast drop shadows & 12px vertical extruded south cliff faces beneath outer south edges
    const SLAB_DEPTH = 12;
    const cliffColor =
      state.hqLevel >= 6
        ? '#854d0e'
        : state.hqLevel >= 4
        ? '#475569'
        : state.hqLevel >= 3
        ? '#7c2d12'
        : '#6b4226';
    const cliffHighlight =
      state.hqLevel >= 6
        ? '#b45309'
        : state.hqLevel >= 4
        ? '#64748b'
        : state.hqLevel >= 3
        ? '#9a3412'
        : '#855432';

    for (let ty = 0; ty < origin.rows; ty++) {
      for (let tx = 0; tx < origin.cols; tx++) {
        if (!isTileUnlocked(grid, tx, ty)) continue;
        if (isTileUnlocked(grid, tx, ty + 1)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);

        // Soft cast drop shadow onto snow below
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.fillRect(x + 2, y + TILE_SIZE + SLAB_DEPTH - 2, TILE_SIZE, 9);

        // Extruded 2.5D vertical earth/stone terrace front face
        ctx.fillStyle = cliffColor;
        ctx.fillRect(x, y + TILE_SIZE, TILE_SIZE, SLAB_DEPTH);

        // Vertical stone/timber bevel ribs along the extruded cliff face
        ctx.fillStyle = cliffHighlight;
        ctx.fillRect(x + 2, y + TILE_SIZE, TILE_SIZE - 4, 3);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.fillRect(x, y + TILE_SIZE + SLAB_DEPTH - 2, TILE_SIZE, 2);
        ctx.fillRect(x + TILE_SIZE * 0.5, y + TILE_SIZE + 2, 1.5, SLAB_DEPTH - 4);
      }
    }

    //    Step 3b: Raised unlocked tile tops with 2.5D top-to-bottom lighting gradient & bevels
    for (let ty = 0; ty < origin.rows; ty++) {
      for (let tx = 0; tx < origin.cols; tx++) {
        if (!isTileUnlocked(grid, tx, ty)) continue;
        const { x, y } = tileToWorldTopLeft(origin, tx, ty);
        const warmth = computeTileWarmth(grid, tx, ty, heatSources);
        const checker = (tx + ty) % 2 === 0;

        if (state.hqLevel >= 6) {
          ctx.fillStyle = checker ? '#f3da9b' : '#ead08d';
        } else if (state.hqLevel >= 4) {
          ctx.fillStyle = checker ? '#d4cab8' : '#c8beab';
        } else if (state.hqLevel >= 3) {
          ctx.fillStyle = checker ? '#d8c2a0' : '#ceb691';
        } else {
          ctx.fillStyle = checker ? '#dbbf93' : '#d2b384';
        }
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // 2.5D angled plane shading: bright sunlit north bevel + subtle darker south edge
        ctx.fillStyle = 'rgba(255, 250, 235, 0.28)';
        ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 5);
        ctx.fillStyle = 'rgba(71, 44, 20, 0.14)';
        ctx.fillRect(x + 1, y + TILE_SIZE - 5, TILE_SIZE - 2, 4);

        // Warm bonfire glow tiled neatly onto the grid
        if (warmth > 0.35) {
          const glowAlpha = Math.min(0.36, (warmth - 0.35) * 0.58);
          ctx.fillStyle = `rgba(251, 146, 60, ${glowAlpha.toFixed(3)})`;
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        }

        // Subtle masonry / timber paving seam
        ctx.strokeStyle = 'rgba(101, 67, 33, 0.26)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

        // Subtle inner corner stone detail so tiles feel handcrafted in 2.5D
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(x + 6, y + 8, 9, 3);
        ctx.fillStyle = 'rgba(92, 58, 28, 0.12)';
        ctx.fillRect(x + TILE_SIZE - 16, y + TILE_SIZE - 12, 8, 3);
      }
    }

    // 4. Cleared obstacle thawed square patches
    for (const obs of state.obstacles) {
      if (!obs.cleared) continue;
      ctx.fillStyle = 'rgba(217, 190, 148, 0.45)';
      ctx.fillRect(obs.x - 28, obs.y - 28, 56, 56);
    }

    // 5. Orthogonal Grid-Aligned Fortress Walkways (NO circular/radial diagonal spokes!)
    this.drawOrthogonalGridRoads(ctx, state, domDef?.pavingColor);

    // 6. 2.5D Fortress Perimeter Palisade Walls, Ramparts & Corner Torch Towers!
    this.drawFortressPerimeterWalls(ctx, state, domDef?.themeColor);

    // 7. Dashed highlight borders strictly around sectors visible at the current step
    ctx.save();
    for (const sector of grid.sectors) {
      if (!isSectorVisibleNow(state, sector)) continue;
      const topLeft = tileToWorldTopLeft(origin, sector.rect.tx, sector.rect.ty);
      const sw = sector.rect.w * TILE_SIZE;
      const sh = sector.rect.h * TILE_SIZE;

      ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
      ctx.fillRect(topLeft.x + 2, topLeft.y + 2, sw - 4, sh - 4);

      ctx.strokeStyle = 'rgba(2, 132, 199, 0.62)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(topLeft.x + 3, topLeft.y + 3, sw - 6, sh - 6);
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  /**
   * Draws clean orthogonal L-shaped grid-aligned timber/cobblestone walkways
   * from central HQ tile to every built facility (never radial diagonal lines).
   */
  private drawOrthogonalGridRoads(
    ctx: CanvasRenderingContext2D,
    state: Readonly<GameState>,
    pavingColor?: string
  ): void {
    const { origin } = state.grid;
    const hqCenter = tileToWorldCenter(origin, origin.hqTileX, origin.hqTileY);

    const drawRoadSegment = (x1: number, y1: number, x2: number, y2: number): void => {
      const horiz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      const halfW = 9;

      // Shadowed road bed
      ctx.fillStyle = 'rgba(69, 41, 18, 0.34)';
      if (horiz) {
        ctx.fillRect(minX - halfW, y1 - halfW + 2, maxX - minX + halfW * 2, halfW * 2);
      } else {
        ctx.fillRect(x1 - halfW, minY - halfW + 2, halfW * 2, maxY - minY + halfW * 2);
      }

      // Main plank / cobble surface
      ctx.fillStyle =
        pavingColor
          ? `${pavingColor}90`
          : state.hqLevel >= 3
          ? 'rgba(148, 138, 124, 0.72)'
          : 'rgba(154, 107, 58, 0.64)';
      if (horiz) {
        ctx.fillRect(minX - halfW, y1 - halfW, maxX - minX + halfW * 2, halfW * 2);
        // Cross timber planks / paving stones aligned to grid
        ctx.fillStyle = 'rgba(255, 244, 214, 0.25)';
        for (let px = minX; px <= maxX; px += 12) {
          ctx.fillRect(px, y1 - halfW + 2, 3, halfW * 2 - 4);
        }
      } else {
        ctx.fillRect(x1 - halfW, minY - halfW, halfW * 2, maxY - minY + halfW * 2);
        ctx.fillStyle = 'rgba(255, 244, 214, 0.25)';
        for (let py = minY; py <= maxY; py += 12) {
          ctx.fillRect(x1 - halfW + 2, py, halfW * 2 - 4, 3);
        }
      }
    };

    ctx.save();
    for (const def of state.stage.facilities) {
      if (!state.facilities[def.id].built) continue;
      const facTile = worldToTile(origin, def.padX, def.padY);
      const facCenter = tileToWorldCenter(origin, facTile.tx, facTile.ty);
      // Orthogonal L-route strictly along tile centers (East/West first, then North/South)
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
   * Draws 2.5D Fortress Palisade Walls (Era 1 Timber Logs -> Era 2-3 Stone Ramparts -> Era 4-6 Steel/Neon Walls)
   * along the outer boundaries of unlocked square territory, leaving open cardinal gateways & adding corner torch posts!
   */
  private drawFortressPerimeterWalls(
    ctx: CanvasRenderingContext2D,
    state: Readonly<GameState>,
    doctrineTheme?: string
  ): void {
    const grid = state.grid;
    const { origin } = grid;
    const isModern = state.hqLevel >= 4;
    const isStone = state.hqLevel >= 2 || state.primitive.bonfireLevel >= 3;

    const wallMain = isModern
      ? '#334155'
      : isStone
      ? '#64748b'
      : '#7c4a21';
    const wallTop = isModern
      ? doctrineTheme ?? '#38bdf8'
      : isStone
      ? '#cbd5e1'
      : '#b47436';
    const wallDark = isModern ? '#0f172a' : isStone ? '#334155' : '#45230b';

    // Collect corner vertices where two perimeter edges meet so we draw sturdy corner fortress towers
    const cornerPosts = new Map<string, { x: number; y: number }>();

    const isCardinalGate = (tx: number, ty: number, dir: 'N' | 'S' | 'W' | 'E'): boolean => {
      if ((dir === 'N' || dir === 'S') && tx === origin.hqTileX) return true;
      if ((dir === 'W' || dir === 'E') && ty === origin.hqTileY) return true;
      return false;
    };

    const drawHorizontalWall = (x: number, y: number, isGate: boolean): void => {
      if (isGate) {
        // Open fortress gateposts on left & right edges of tile
        this.drawGatePost(ctx, x + 5, y, wallMain, wallTop, wallDark, isModern);
        this.drawGatePost(ctx, x + TILE_SIZE - 5, y, wallMain, wallTop, wallDark, isModern);
        return;
      }

      // Ground shadow under wall
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(x, y + 2, TILE_SIZE, 5);

      if (!isModern && !isStone) {
        // Era 1 Timber Palisade Logs (6 vertical sharpened logs per 64px tile)
        const logCount = 6;
        const logW = TILE_SIZE / logCount;
        for (let i = 0; i < logCount; i++) {
          const lx = x + i * logW;
          ctx.fillStyle = i % 2 === 0 ? '#7c4a21' : '#6c3e1a';
          ctx.fillRect(lx + 1, y - 13, logW - 1.5, 16);
          // Sharpened sunlit log tip
          ctx.fillStyle = '#c48647';
          ctx.beginPath();
          ctx.moveTo(lx + 1, y - 13);
          ctx.lineTo(lx + logW * 0.5, y - 18);
          ctx.lineTo(lx + logW - 0.5, y - 13);
          ctx.closePath();
          ctx.fill();
        }
        // Horizontal lashed crossbeam
        ctx.fillStyle = wallDark;
        ctx.fillRect(x, y - 7, TILE_SIZE, 3.5);
        ctx.fillStyle = '#a1622e';
        ctx.fillRect(x, y - 7, TILE_SIZE, 1.2);
      } else {
        // Stone / Steel 2.5D Fortress Rampart with Crenellations
        ctx.fillStyle = wallMain;
        ctx.fillRect(x, y - 13, TILE_SIZE, 16);
        // Stone/Steel base shadow
        ctx.fillStyle = wallDark;
        ctx.fillRect(x, y - 1, TILE_SIZE, 4);
        // Battlement merlons along top
        for (let i = 0; i < 4; i++) {
          const mx = x + i * 16 + 2;
          ctx.fillStyle = wallMain;
          ctx.fillRect(mx, y - 18, 11, 6);
          ctx.fillStyle = wallTop;
          ctx.fillRect(mx, y - 18, 11, 2.2);
        }
        // Accent trim strip
        ctx.fillStyle = wallTop;
        ctx.fillRect(x, y - 11, TILE_SIZE, 2);
      }
    };

    const drawVerticalWall = (x: number, y: number, isGate: boolean): void => {
      if (isGate) {
        this.drawGatePost(ctx, x, y + 6, wallMain, wallTop, wallDark, isModern);
        this.drawGatePost(ctx, x, y + TILE_SIZE - 6, wallMain, wallTop, wallDark, isModern);
        return;
      }

      // Shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fillRect(x - 3, y, 10, TILE_SIZE);

      // Vertical wall body (2.5D side thickness)
      ctx.fillStyle = wallDark;
      ctx.fillRect(x - 5, y, 10, TILE_SIZE);
      ctx.fillStyle = wallMain;
      ctx.fillRect(x - 4, y, 8, TILE_SIZE);
      ctx.fillStyle = wallTop;
      ctx.fillRect(x - 3, y, 3, TILE_SIZE);

      // Post rivets / timber cross-ties
      ctx.fillStyle = wallDark;
      for (let py = y + 8; py < y + TILE_SIZE; py += 16) {
        ctx.fillRect(x - 5, py, 10, 2);
      }
    };

    ctx.save();
    for (let ty = 0; ty < origin.rows; ty++) {
      for (let tx = 0; tx < origin.cols; tx++) {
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

    // Draw chunky 2.5D corner watchtower posts with warm glowing torch braziers!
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
    // Warm gatepost lantern dot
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
    // Cast base shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2.5D Corner Bastion Pillar
    ctx.fillStyle = wallDark;
    ctx.fillRect(x - 8, y - 22, 16, 25);
    ctx.fillStyle = wallMain;
    ctx.fillRect(x - 7, y - 22, 14, 22);
    ctx.fillStyle = wallTop;
    ctx.fillRect(x - 8, y - 24, 16, 4);

    // Corner Torch Flame / Beacon Glow
    const glowColor = isModern ? doctrineTheme ?? '#38bdf8' : '#f97316';
    const coreColor = isModern ? '#e0f2fe' : '#fef08a';
    ctx.fillStyle = `${glowColor}44`;
    ctx.beginPath();
    ctx.arc(x, y - 27, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(x, y - 27, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(x, y - 27.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
