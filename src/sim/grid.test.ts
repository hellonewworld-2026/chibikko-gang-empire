import { describe, expect, it } from 'vitest';
import {
  canPlaceFootprint,
  computeTileWarmth,
  createInitialGridState,
  getEffectiveSectorCost,
  isSectorUnlockable,
  isTileUnlocked,
  isTileWarm,
  rectsOverlap,
  TILE_SIZE,
  tileToWorldCenter,
  worldToTile,
  type HeatSource,
} from './grid';

describe('Square Grid Territory & Warmth (src/sim/grid.ts)', () => {
  it('centers the tile grid exactly on HQ and round-trips tile/world coordinates', () => {
    const grid = createInitialGridState(2000, 1500, 1000, 750);
    const center = tileToWorldCenter(grid.origin, grid.origin.hqTileX, grid.origin.hqTileY);
    expect(center).toEqual({ x: 1000, y: 750 });

    const back = worldToTile(grid.origin, 1000, 750);
    expect(back).toEqual({ tx: grid.origin.hqTileX, ty: grid.origin.hqTileY });

    const eastNeighbor = worldToTile(grid.origin, 1000 + TILE_SIZE, 750);
    expect(eastNeighbor).toEqual({ tx: grid.origin.hqTileX + 1, ty: grid.origin.hqTileY });
  });

  it('defines 20 non-overlapping expansion sectors inside world bounds', () => {
    const grid = createInitialGridState(2000, 1500, 1000, 750);
    expect(grid.sectors.length).toBe(20);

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
  });

  it('allows only orthogonal neighbors of unlocked territory to be unlocked, with 1.35x cost growth', () => {
    const grid = createInitialGridState(2000, 1500, 1000, 750);
    const unlockableAtStart = grid.sectors.filter((s) => isSectorUnlockable(grid, s)).map((s) => s.id);
    expect(unlockableAtStart.sort()).toEqual(['sec_r1_e', 'sec_r1_n', 'sec_r1_s', 'sec_r1_w']);

    const east = grid.sectors.find((s) => s.id === 'sec_r1_e')!;
    const cost0 = getEffectiveSectorCost(grid, east);
    expect(cost0.wood).toBe(18);

    // Unlock east sector -> corner NE/SE and outer east become unlockable
    grid.unlockedSectorIds.push('sec_r1_e');
    expect(isTileUnlocked(grid, east.rect.tx, east.rect.ty)).toBe(true);
    expect(isSectorUnlockable(grid, east)).toBe(false);
    expect(isSectorUnlockable(grid, grid.sectors.find((s) => s.id === 'sec_r1_ne')!)).toBe(true);
    expect(isSectorUnlockable(grid, grid.sectors.find((s) => s.id === 'sec_r2_e')!)).toBe(true);

    const west = grid.sectors.find((s) => s.id === 'sec_r1_w')!;
    const cost1 = getEffectiveSectorCost(grid, west);
    expect(cost1.wood).toBe(Math.ceil(18 * 1.35));
  });

  it('computes tile-based warmth from heat sources and validates footprint placement', () => {
    const grid = createInitialGridState(2000, 1500, 1000, 750);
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
