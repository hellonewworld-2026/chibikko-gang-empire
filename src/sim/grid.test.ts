import { describe, expect, it } from 'vitest';
import {
  HQ_X,
  HQ_Y,
  STAGE1_FACILITIES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../data/stages/stage1_snowlot';
import {
  canPlaceFootprint,
  computeTileWarmth,
  createInitialGridState,
  getEffectiveSectorCost,
  isSectorUnlockable,
  isTileInRect,
  isTileUnlocked,
  isTileWarm,
  rectsOverlap,
  RING_COST_GROWTH,
  TILE_SIZE,
  tileToWorldCenter,
  worldToTile,
  type HeatSource,
} from './grid';

describe('Square Grid Territory & Warmth (src/sim/grid.ts)', () => {
  it('centers the tile grid exactly on HQ and round-trips tile/world coordinates', () => {
    const grid = createInitialGridState(WORLD_WIDTH, WORLD_HEIGHT, HQ_X, HQ_Y);
    const center = tileToWorldCenter(grid.origin, grid.origin.hqTileX, grid.origin.hqTileY);
    expect(center).toEqual({ x: HQ_X, y: HQ_Y });

    const back = worldToTile(grid.origin, HQ_X, HQ_Y);
    expect(back).toEqual({ tx: grid.origin.hqTileX, ty: grid.origin.hqTileY });

    const eastNeighbor = worldToTile(grid.origin, HQ_X + TILE_SIZE, HQ_Y);
    expect(eastNeighbor).toEqual({ tx: grid.origin.hqTileX + 1, ty: grid.origin.hqTileY });
  });

  it('defines 40 non-overlapping expansion sectors inside 45x35 world bounds covering all 32 facilities', () => {
    const grid = createInitialGridState(WORLD_WIDTH, WORLD_HEIGHT, HQ_X, HQ_Y);
    expect(grid.origin.cols).toBe(45);
    expect(grid.origin.rows).toBe(35);
    expect(grid.sectors.length).toBe(40);

    const allRects = [grid.coreRect, ...grid.sectors.map((s) => s.rect)];
    for (let i = 0; i < allRects.length; i++) {
      const r = allRects[i];
      expect(r.tx).toBeGreaterThanOrEqual(0);
      expect(r.ty).toBeGreaterThanOrEqual(0);
      expect(r.tx + r.w).toBeLessThanOrEqual(grid.origin.cols);
      expect(r.ty + r.h).toBeLessThanOrEqual(grid.origin.rows);
      for (let j = i + 1; j < allRects.length; j++) {
        expect(rectsOverlap(r, allRects[j])).toBe(false);
      }
    }

    // Verify all 32 facilities (including Era 5-6 outer wings) lie strictly inside unlockable tiles
    expect(STAGE1_FACILITIES.length).toBe(32);
    for (const def of STAGE1_FACILITIES) {
      const t = worldToTile(grid.origin, def.x, def.y);
      expect(allRects.some((r) => isTileInRect(t.tx, t.ty, r))).toBe(true);
    }

    // Verify Ring 3 & Ring 4 carry minEra >= 2 gates
    const ring3 = grid.sectors.filter((s) => s.ring === 3);
    const ring4 = grid.sectors.filter((s) => s.ring === 4);
    expect(ring3.length).toBe(12);
    expect(ring4.length).toBe(8);
    expect(ring3.every((s) => (s.minEra ?? 1) >= 2)).toBe(true);
    expect(ring4.every((s) => (s.minEra ?? 1) >= 4)).toBe(true);
  });

  it('allows only orthogonal neighbors of unlocked territory to be unlocked, with per-ring growth', () => {
    const grid = createInitialGridState(WORLD_WIDTH, WORLD_HEIGHT, HQ_X, HQ_Y);
    const unlockableAtStart = grid.sectors.filter((s) => isSectorUnlockable(grid, s)).map((s) => s.id);
    expect(unlockableAtStart.sort()).toEqual(['sec_r1_e', 'sec_r1_n', 'sec_r1_s', 'sec_r1_w']);

    const east = grid.sectors.find((s) => s.id === 'sec_r1_e')!;
    const cost0 = getEffectiveSectorCost(grid, east);
    expect(cost0.wood).toBe(12);

    // Unlock east sector -> corner NE/SE and outer east become unlockable
    grid.unlockedSectorIds.push('sec_r1_e');
    expect(isTileUnlocked(grid, east.rect.tx, east.rect.ty)).toBe(true);
    expect(isSectorUnlockable(grid, east)).toBe(false);
    expect(isSectorUnlockable(grid, grid.sectors.find((s) => s.id === 'sec_r1_ne')!)).toBe(true);
    expect(isSectorUnlockable(grid, grid.sectors.find((s) => s.id === 'sec_r2_e')!)).toBe(true);

    const west = grid.sectors.find((s) => s.id === 'sec_r1_w')!;
    const cost1 = getEffectiveSectorCost(grid, west);
    expect(cost1.wood).toBe(Math.ceil(12 * RING_COST_GROWTH[1]));

    // Ring 2 cost grows independently of Ring 1 count
    const r2East = grid.sectors.find((s) => s.id === 'sec_r2_e')!;
    const r2Cost0 = getEffectiveSectorCost(grid, r2East);
    expect(r2Cost0.wood).toBe(r2East.baseCost.wood);
    grid.unlockedSectorIds.push('sec_r2_e');
    const r2West = grid.sectors.find((s) => s.id === 'sec_r2_w')!;
    expect(getEffectiveSectorCost(grid, r2West).wood).toBe(
      Math.ceil((r2West.baseCost.wood ?? 0) * RING_COST_GROWTH[2])
    );
  });

  it('computes tile-based warmth from heat sources and validates footprint placement', () => {
    const grid = createInitialGridState(WORLD_WIDTH, WORLD_HEIGHT, HQ_X, HQ_Y);
    const sources: HeatSource[] = [
      { tx: grid.origin.hqTileX, ty: grid.origin.hqTileY, radiusTiles: 3.5, intensity: 1 },
    ];

    expect(computeTileWarmth(grid, grid.origin.hqTileX, grid.origin.hqTileY, sources)).toBeGreaterThan(0.9);
    expect(isTileWarm(grid, grid.origin.hqTileX + 2, grid.origin.hqTileY, sources)).toBe(true);
    expect(isTileWarm(grid, grid.origin.hqTileX + 6, grid.origin.hqTileY, sources)).toBe(false);

    // If bonfire dies (intensity 0), even core tiles turn freezing!
    const deadFire: HeatSource[] = [
      { tx: grid.origin.hqTileX, ty: grid.origin.hqTileY, radiusTiles: 3.5, intensity: 0 },
    ];
    expect(isTileWarm(grid, grid.origin.hqTileX, grid.origin.hqTileY, deadFire)).toBe(false);

    // Placement validation
    const hqRect = { tx: grid.origin.hqTileX - 1, ty: grid.origin.hqTileY - 1, w: 3, h: 3 };
    expect(canPlaceFootprint(grid, { tx: grid.origin.hqTileX - 2, ty: grid.origin.hqTileY - 2, w: 1, h: 1 }, [hqRect]).ok).toBe(true);
    expect(canPlaceFootprint(grid, { tx: grid.origin.hqTileX, ty: grid.origin.hqTileY, w: 1, h: 1 }, [hqRect]).reason).toBe('occupied');
    expect(canPlaceFootprint(grid, { tx: grid.origin.hqTileX + 3, ty: grid.origin.hqTileY, w: 1, h: 1 }, [hqRect]).reason).toBe('locked_snow');
    expect(canPlaceFootprint(grid, { tx: -1, ty: 0, w: 1, h: 1 }, [hqRect]).reason).toBe('out_of_bounds');
  });
});
