import type { ItemCostMap, ItemId } from '../data/items';
import type { EraLevel, FacilityId } from '../data/stages/types';

export const TILE_SIZE = 64;
export const SECTOR_COST_GROWTH = 1.35;

export const RING_COST_GROWTH: Readonly<Record<1 | 2 | 3 | 4, number>> = {
  1: 1.35,
  2: 1.16,
  3: 1.15,
  4: 1.15,
};

export interface TileCoord {
  readonly tx: number;
  readonly ty: number;
}

export interface TileRect {
  readonly tx: number;
  readonly ty: number;
  readonly w: number;
  readonly h: number;
}

export interface GridOrigin {
  readonly cols: number;
  readonly rows: number;
  readonly originX: number;
  readonly originY: number;
  readonly hqTileX: number;
  readonly hqTileY: number;
}

export interface SectorDef {
  readonly id: string;
  readonly name: string;
  readonly ring: 1 | 2 | 3 | 4;
  /** Minimum HQ Era required before this sector becomes visible & unlockable (default 1) */
  readonly minEra?: EraLevel;
  readonly rect: TileRect;
  /** World-space edge pad where the player stands to shovel/unlock this sector */
  readonly padTileX: number;
  readonly padTileY: number;
  /** Base cost before per-ring exponential growth scaling */
  readonly baseCost: ItemCostMap;
}

export interface HeatSource {
  readonly tx: number;
  readonly ty: number;
  /** Heat reach in tiles (Manhattan/Chebyshev blended) */
  readonly radiusTiles: number;
  /** 0..1 intensity multiplier (e.g. drops when bonfire fuel is low) */
  readonly intensity: number;
}

export interface GridPlacement {
  readonly facilityId: FacilityId;
  readonly tx: number;
  readonly ty: number;
  /** Optional relative tile offset from (origin.hqTileX, origin.hqTileY) for map-resize resilience */
  readonly dtx?: number;
  readonly dty?: number;
  readonly w: number;
  readonly h: number;
}

export interface TerritoryGridState {
  readonly origin: GridOrigin;
  readonly coreRect: TileRect;
  readonly sectors: readonly SectorDef[];
  unlockedSectorIds: string[];
  sectorPaid: Record<string, Partial<Record<ItemId, number>>>;
  /** Custom placements used once free-placement mode is unlocked */
  customPlacements: Record<string, GridPlacement>;
  freePlacementUnlocked: boolean;
}

export type PlacementFailureReason =
  | 'out_of_bounds'
  | 'locked_snow'
  | 'occupied';

export interface PlacementCheckResult {
  readonly ok: boolean;
  readonly reason?: PlacementFailureReason;
  readonly message?: string;
}

export function createGridOrigin(
  worldWidth: number,
  worldHeight: number,
  hqX: number,
  hqY: number
): GridOrigin {
  const cols = Math.floor(worldWidth / TILE_SIZE);
  const rows = Math.floor(worldHeight / TILE_SIZE);
  const hqTileX = Math.floor(hqX / TILE_SIZE);
  const hqTileY = Math.floor(hqY / TILE_SIZE);
  // Align tile grid so (hqX, hqY) is the exact center of (hqTileX, hqTileY)
  const originX = hqX - (hqTileX + 0.5) * TILE_SIZE;
  const originY = hqY - (hqTileY + 0.5) * TILE_SIZE;
  return { cols, rows, originX, originY, hqTileX, hqTileY };
}

export function worldToTile(origin: GridOrigin, x: number, y: number): TileCoord {
  return {
    tx: Math.floor((x - origin.originX) / TILE_SIZE),
    ty: Math.floor((y - origin.originY) / TILE_SIZE),
  };
}

export function tileToWorldCenter(origin: GridOrigin, tx: number, ty: number): { x: number; y: number } {
  return {
    x: origin.originX + (tx + 0.5) * TILE_SIZE,
    y: origin.originY + (ty + 0.5) * TILE_SIZE,
  };
}

export function tileToWorldTopLeft(origin: GridOrigin, tx: number, ty: number): { x: number; y: number } {
  return {
    x: origin.originX + tx * TILE_SIZE,
    y: origin.originY + ty * TILE_SIZE,
  };
}

export function isTileInRect(tx: number, ty: number, r: TileRect): boolean {
  return tx >= r.tx && tx < r.tx + r.w && ty >= r.ty && ty < r.ty + r.h;
}

export function rectsOverlap(a: TileRect, b: TileRect): boolean {
  return a.tx < b.tx + b.w && a.tx + a.w > b.tx && a.ty < b.ty + b.h && a.ty + a.h > b.ty;
}

/** Build the 20 seamless expansion sectors surrounding the central 5x5 core. */
export function buildDefaultSectors(hqTileX: number, hqTileY: number): SectorDef[] {
  const cx = hqTileX;
  const cy = hqTileY;
  // Core is [cx-2 .. cx+2] x [cy-2 .. cy+2] (5x5)
  return [
    // Ring 1 — 4 cardinal sectors immediately adjacent to the 5x5 core
    {
      id: 'sec_r1_e',
      name: '東の雪原',
      ring: 1,
      rect: { tx: cx + 3, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx + 3,
      padTileY: cy,
      baseCost: { wood: 12 },
    },
    {
      id: 'sec_r1_w',
      name: '西の林縁',
      ring: 1,
      rect: { tx: cx - 5, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx - 3,
      padTileY: cy,
      baseCost: { wood: 12 },
    },
    {
      id: 'sec_r1_n',
      name: '北の岩場',
      ring: 1,
      rect: { tx: cx - 2, ty: cy - 5, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy - 3,
      baseCost: { wood: 14 },
    },
    {
      id: 'sec_r1_s',
      name: '南の獣道',
      ring: 1,
      rect: { tx: cx - 2, ty: cy + 3, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy + 3,
      baseCost: { wood: 14 },
    },

    // Ring 1 — 4 corner 3x3 sectors
    {
      id: 'sec_r1_ne',
      name: '北東の岩陰',
      ring: 1,
      rect: { tx: cx + 3, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx + 3,
      padTileY: cy - 3,
      baseCost: { wood: 14 },
    },
    {
      id: 'sec_r1_nw',
      name: '北西の雪だまり',
      ring: 1,
      rect: { tx: cx - 5, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx - 3,
      padTileY: cy - 3,
      baseCost: { wood: 14 },
    },
    {
      id: 'sec_r1_se',
      name: '南東の枯れ木林',
      ring: 1,
      rect: { tx: cx + 3, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx + 3,
      padTileY: cy + 3,
      baseCost: { wood: 14 },
    },
    {
      id: 'sec_r1_sw',
      name: '南西の氷原',
      ring: 1,
      rect: { tx: cx - 5, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx - 3,
      padTileY: cy + 3,
      baseCost: { wood: 14 },
    },

    // Ring 2 — 4 cardinal outer sectors (Era 1+)
    {
      id: 'sec_r2_n',
      name: '北の極寒峠',
      ring: 2,
      minEra: 1,
      rect: { tx: cx - 2, ty: cy - 8, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy - 6,
      baseCost: { wood: 80, stone: 28 },
    },
    {
      id: 'sec_r2_s',
      name: '南の凍土',
      ring: 2,
      minEra: 1,
      rect: { tx: cx - 2, ty: cy + 6, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy + 6,
      baseCost: { wood: 80, stone: 28 },
    },
    {
      id: 'sec_r2_w',
      name: '西の深森',
      ring: 2,
      minEra: 1,
      rect: { tx: cx - 8, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx - 6,
      padTileY: cy,
      baseCost: { wood: 80, stone: 28 },
    },
    {
      id: 'sec_r2_e',
      name: '東の断崖',
      ring: 2,
      minEra: 1,
      rect: { tx: cx + 6, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx + 6,
      padTileY: cy,
      baseCost: { wood: 80, stone: 28 },
    },

    // Ring 2 — 8 outer flank 3x3 sectors (Era 2+)
    {
      id: 'sec_r2_nnw',
      name: '北西の峠',
      ring: 2,
      minEra: 2,
      rect: { tx: cx - 5, ty: cy - 8, w: 3, h: 3 },
      padTileX: cx - 3,
      padTileY: cy - 6,
      baseCost: { wood: 95, stone: 36 },
    },
    {
      id: 'sec_r2_nne',
      name: '北東の峠',
      ring: 2,
      minEra: 2,
      rect: { tx: cx + 3, ty: cy - 8, w: 3, h: 3 },
      padTileX: cx + 3,
      padTileY: cy - 6,
      baseCost: { wood: 95, stone: 36 },
    },
    {
      id: 'sec_r2_wnw',
      name: '西奥の雪林',
      ring: 2,
      minEra: 2,
      rect: { tx: cx - 8, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx - 6,
      padTileY: cy - 3,
      baseCost: { wood: 95, stone: 36 },
    },
    {
      id: 'sec_r2_ene',
      name: '東奥の岩山',
      ring: 2,
      minEra: 2,
      rect: { tx: cx + 6, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx + 6,
      padTileY: cy - 3,
      baseCost: { wood: 95, stone: 36 },
    },
    {
      id: 'sec_r2_wsw',
      name: '南西の深雪',
      ring: 2,
      minEra: 2,
      rect: { tx: cx - 8, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx - 6,
      padTileY: cy + 3,
      baseCost: { wood: 95, stone: 36 },
    },
    {
      id: 'sec_r2_ese',
      name: '南東の深雪',
      ring: 2,
      minEra: 2,
      rect: { tx: cx + 6, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx + 6,
      padTileY: cy + 3,
      baseCost: { wood: 95, stone: 36 },
    },
    {
      id: 'sec_r2_ssw',
      name: '南西の凍原',
      ring: 2,
      minEra: 2,
      rect: { tx: cx - 5, ty: cy + 6, w: 3, h: 3 },
      padTileX: cx - 3,
      padTileY: cy + 6,
      baseCost: { wood: 95, stone: 36 },
    },
    {
      id: 'sec_r2_sse',
      name: '南東の凍原',
      ring: 2,
      minEra: 2,
      rect: { tx: cx + 3, ty: cy + 6, w: 3, h: 3 },
      padTileX: cx + 3,
      padTileY: cy + 6,
      baseCost: { wood: 95, stone: 36 },
    },

    // Ring 3 — 4 cardinal frontier sectors (Era 2+)
    {
      id: 'sec_r3_n',
      name: '北外縁・採石高原',
      ring: 3,
      minEra: 2,
      rect: { tx: cx - 2, ty: cy - 11, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy - 9,
      baseCost: { wood: 145, stone: 65, cash: 520 },
    },
    {
      id: 'sec_r3_s',
      name: '南外縁・交易街道',
      ring: 3,
      minEra: 2,
      rect: { tx: cx - 2, ty: cy + 9, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy + 9,
      baseCost: { wood: 145, stone: 65, cash: 520 },
    },
    {
      id: 'sec_r3_w',
      name: '西外縁・鉄鉱谷',
      ring: 3,
      minEra: 2,
      rect: { tx: cx - 11, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx - 9,
      padTileY: cy,
      baseCost: { wood: 145, stone: 65, cash: 520 },
    },
    {
      id: 'sec_r3_e',
      name: '東外縁・青銅鉱山',
      ring: 3,
      minEra: 2,
      rect: { tx: cx + 9, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx + 9,
      padTileY: cy,
      baseCost: { wood: 145, stone: 65, cash: 520 },
    },

    // Ring 3 — 8 outer flank frontier sectors (Era 3+)
    {
      id: 'sec_r3_nnw',
      name: '北西フロンティア',
      ring: 3,
      minEra: 3,
      rect: { tx: cx - 5, ty: cy - 11, w: 3, h: 3 },
      padTileX: cx - 3,
      padTileY: cy - 9,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },
    {
      id: 'sec_r3_nne',
      name: '北東フロンティア',
      ring: 3,
      minEra: 3,
      rect: { tx: cx + 3, ty: cy - 11, w: 3, h: 3 },
      padTileX: cx + 3,
      padTileY: cy - 9,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },
    {
      id: 'sec_r3_wnw',
      name: '西奥・古鉱脈',
      ring: 3,
      minEra: 3,
      rect: { tx: cx - 11, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx - 9,
      padTileY: cy - 3,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },
    {
      id: 'sec_r3_ene',
      name: '東奥・城塞高地',
      ring: 3,
      minEra: 3,
      rect: { tx: cx + 9, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx + 9,
      padTileY: cy - 3,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },
    {
      id: 'sec_r3_wsw',
      name: '南西・鍛冶原野',
      ring: 3,
      minEra: 3,
      rect: { tx: cx - 11, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx - 9,
      padTileY: cy + 3,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },
    {
      id: 'sec_r3_ese',
      name: '南東・鉄鎖丘陵',
      ring: 3,
      minEra: 3,
      rect: { tx: cx + 9, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx + 9,
      padTileY: cy + 3,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },
    {
      id: 'sec_r3_ssw',
      name: '南西外縁・氷結林',
      ring: 3,
      minEra: 3,
      rect: { tx: cx - 5, ty: cy + 9, w: 3, h: 3 },
      padTileX: cx - 3,
      padTileY: cy + 9,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },
    {
      id: 'sec_r3_sse',
      name: '南東外縁・氷結林',
      ring: 3,
      minEra: 3,
      rect: { tx: cx + 3, ty: cy + 9, w: 3, h: 3 },
      padTileX: cx + 3,
      padTileY: cy + 9,
      baseCost: { wood: 190, stone: 90, scrap: 45, cash: 1650 },
    },

    // Ring 4 — 4 cardinal grand frontier sectors (Era 4+)
    {
      id: 'sec_r4_n',
      name: '最北・氷河要塞地帯',
      ring: 4,
      minEra: 4,
      rect: { tx: cx - 2, ty: cy - 14, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy - 12,
      baseCost: { stone: 135, scrap: 190, ice: 65, cash: 11000 },
    },
    {
      id: 'sec_r4_s',
      name: '最南・蒸気大運河',
      ring: 4,
      minEra: 4,
      rect: { tx: cx - 2, ty: cy + 12, w: 5, h: 3 },
      padTileX: cx,
      padTileY: cy + 12,
      baseCost: { stone: 135, scrap: 190, ice: 65, cash: 11000 },
    },
    {
      id: 'sec_r4_w',
      name: '最西・深層氷晶鉱床',
      ring: 4,
      minEra: 4,
      rect: { tx: cx - 14, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx - 12,
      padTileY: cy,
      baseCost: { stone: 135, scrap: 190, ice: 65, cash: 11000 },
    },
    {
      id: 'sec_r4_e',
      name: '最東・黄金氷原',
      ring: 4,
      minEra: 4,
      rect: { tx: cx + 12, ty: cy - 2, w: 3, h: 5 },
      padTileX: cx + 12,
      padTileY: cy,
      baseCost: { stone: 135, scrap: 190, ice: 65, cash: 11000 },
    },

    // Ring 4 — 4 grand wing sectors (Era 5+)
    {
      id: 'sec_r4_nw',
      name: '極北西・ネオ鉱区',
      ring: 4,
      minEra: 5,
      rect: { tx: cx - 14, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx - 12,
      padTileY: cy - 3,
      baseCost: { stone: 190, scrap: 380, ice: 185, cash: 38000 },
    },
    {
      id: 'sec_r4_ne',
      name: '極北東・軌道港湾',
      ring: 4,
      minEra: 5,
      rect: { tx: cx + 12, ty: cy - 5, w: 3, h: 3 },
      padTileX: cx + 12,
      padTileY: cy - 3,
      baseCost: { stone: 190, scrap: 380, ice: 185, cash: 38000 },
    },
    {
      id: 'sec_r4_sw',
      name: '極南西・量子採掘区',
      ring: 4,
      minEra: 5,
      rect: { tx: cx - 14, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx - 12,
      padTileY: cy + 3,
      baseCost: { stone: 190, scrap: 380, ice: 185, cash: 38000 },
    },
    {
      id: 'sec_r4_se',
      name: '極南東・黄金商業区',
      ring: 4,
      minEra: 5,
      rect: { tx: cx + 12, ty: cy + 3, w: 3, h: 3 },
      padTileX: cx + 12,
      padTileY: cy + 3,
      baseCost: { stone: 190, scrap: 380, ice: 185, cash: 38000 },
    },
  ];
}

export function createInitialGridState(
  worldWidth: number,
  worldHeight: number,
  hqX: number,
  hqY: number
): TerritoryGridState {
  const origin = createGridOrigin(worldWidth, worldHeight, hqX, hqY);
  const coreRect: TileRect = {
    tx: origin.hqTileX - 2,
    ty: origin.hqTileY - 2,
    w: 5,
    h: 5,
  };
  return {
    origin,
    coreRect,
    sectors: buildDefaultSectors(origin.hqTileX, origin.hqTileY),
    unlockedSectorIds: [],
    sectorPaid: {},
    customPlacements: {},
    freePlacementUnlocked: false,
  };
}

export function getSectorById(grid: Readonly<TerritoryGridState>, sectorId: string): SectorDef | undefined {
  return grid.sectors.find((s) => s.id === sectorId);
}

/** True if tile (tx, ty) belongs to the initial 5x5 core or any unlocked sector. */
export function isTileUnlocked(grid: Readonly<TerritoryGridState>, tx: number, ty: number): boolean {
  if (isTileInRect(tx, ty, grid.coreRect)) return true;
  for (const id of grid.unlockedSectorIds) {
    const sec = getSectorById(grid, id);
    if (sec && isTileInRect(tx, ty, sec.rect)) return true;
  }
  return false;
}

export function isWorldPosUnlocked(grid: Readonly<TerritoryGridState>, x: number, y: number): boolean {
  const { tx, ty } = worldToTile(grid.origin, x, y);
  return isTileUnlocked(grid, tx, ty);
}

/** True if the sector is still locked and shares at least one orthogonal tile edge with unlocked turf. */
export function isSectorUnlockable(grid: Readonly<TerritoryGridState>, sector: SectorDef): boolean {
  if (grid.unlockedSectorIds.includes(sector.id)) return false;
  const { tx, ty, w, h } = sector.rect;
  // Check top & bottom edges
  for (let x = tx; x < tx + w; x++) {
    if (isTileUnlocked(grid, x, ty - 1) || isTileUnlocked(grid, x, ty + h)) return true;
  }
  // Check left & right edges
  for (let y = ty; y < ty + h; y++) {
    if (isTileUnlocked(grid, tx - 1, y) || isTileUnlocked(grid, tx + w, y)) return true;
  }
  return false;
}

/** Per-ring exponential snow-clearing cost that scales smoothly across all 40 sectors without overflow. */
export function getEffectiveSectorCost(
  grid: Readonly<TerritoryGridState>,
  sector: SectorDef
): ItemCostMap {
  let unlockedInRing = 0;
  for (const id of grid.unlockedSectorIds) {
    if (getSectorById(grid, id)?.ring === sector.ring) {
      unlockedInRing += 1;
    }
  }
  const growth = RING_COST_GROWTH[sector.ring];
  const mult = Math.pow(growth, unlockedInRing);
  const out: Partial<Record<ItemId, number>> = {};
  for (const [k, v] of Object.entries(sector.baseCost)) {
    if (typeof v === 'number' && v > 0) {
      out[k as ItemId] = Math.ceil(v * mult);
    }
  }
  return out;
}

export function getSectorPadWorldPos(
  grid: Readonly<TerritoryGridState>,
  sector: SectorDef
): { x: number; y: number } {
  return tileToWorldCenter(grid.origin, sector.padTileX, sector.padTileY);
}

/**
 * Tile-based warmth field (0..1) computed from heat sources (central bonfire, hearths, etc.).
 * Unlocked territory retains a baseline warmth floor (0.35) near the fire while snow tiles
 * outside heat reach drop to 0 so warmth visually and mechanically follows the square grid.
 */
export function computeTileWarmth(
  grid: Readonly<TerritoryGridState>,
  tx: number,
  ty: number,
  heatSources: readonly HeatSource[]
): number {
  let best = 0;
  for (const src of heatSources) {
    if (src.intensity <= 0 || src.radiusTiles <= 0) continue;
    // Blended Chebyshev + Euclidean metric gives crisp square-ish warmth contours on the tile grid
    const dx = Math.abs(tx - src.tx);
    const dy = Math.abs(ty - src.ty);
    const cheb = Math.max(dx, dy);
    const eucl = Math.hypot(dx, dy);
    const d = cheb * 0.65 + eucl * 0.35;
    if (d <= src.radiusTiles) {
      const w = (1 - d / (src.radiusTiles + 0.5)) * src.intensity;
      if (w > best) best = w;
    }
  }
  if (isTileUnlocked(grid, tx, ty)) {
    // Unlocked territory connected to the active bonfire stays sheltered if fire is burning
    const mainIntensity = heatSources[0]?.intensity ?? 1;
    if (mainIntensity > 0.1) {
      best = Math.max(best, 0.32 * mainIntensity);
    }
  }
  return Math.max(0, Math.min(1, best));
}

export function isTileWarm(
  grid: Readonly<TerritoryGridState>,
  tx: number,
  ty: number,
  heatSources: readonly HeatSource[]
): boolean {
  return computeTileWarmth(grid, tx, ty, heatSources) >= 0.25;
}

export function canPlaceFootprint(
  grid: Readonly<TerritoryGridState>,
  footprint: TileRect,
  occupiedRects: readonly TileRect[]
): PlacementCheckResult {
  const { cols, rows } = grid.origin;
  if (
    footprint.tx < 0 ||
    footprint.ty < 0 ||
    footprint.tx + footprint.w > cols ||
    footprint.ty + footprint.h > rows
  ) {
    return { ok: false, reason: 'out_of_bounds', message: 'マップ外には置けません' };
  }

  for (let y = footprint.ty; y < footprint.ty + footprint.h; y++) {
    for (let x = footprint.tx; x < footprint.tx + footprint.w; x++) {
      if (!isTileUnlocked(grid, x, y)) {
        return { ok: false, reason: 'locked_snow', message: '雪に埋もれています（先に除雪が必要）' };
      }
    }
  }

  for (const occ of occupiedRects) {
    if (rectsOverlap(footprint, occ)) {
      return { ok: false, reason: 'occupied', message: '他の施設と重なっています' };
    }
  }

  return { ok: true };
}
