import type { FacilityDef } from '../data/stages/types';
import { TILE_SIZE, worldToTile } from './grid';
import type { GameState } from './types';

export interface FacilityWorldPos {
  readonly x: number;
  readonly y: number;
  readonly padX: number;
  readonly padY: number;
  readonly tx: number;
  readonly ty: number;
  readonly tileW: number;
  readonly tileH: number;
}

/**
 * Single source of truth for a facility's world position and footprint tiles.
 * Resolves `state.grid.customPlacements` (supporting relative HQ offsets `dtx/dty`)
 * with exact fallback to static `def` coordinates.
 */
export function getFacilityWorldPos(
  state: Readonly<Pick<GameState, 'grid'>>,
  def: Readonly<FacilityDef>
): FacilityWorldPos {
  const origin = state.grid.origin;
  const tileW = def.tileW ?? 2;
  const tileH = def.tileH ?? 2;
  const custom = state.grid.customPlacements[def.id];

  if (custom) {
    const tx =
      typeof custom.dtx === 'number' && Number.isFinite(custom.dtx)
        ? origin.hqTileX + custom.dtx
        : custom.tx;
    const ty =
      typeof custom.dty === 'number' && Number.isFinite(custom.dty)
        ? origin.hqTileY + custom.dty
        : custom.ty;
    const w = custom.w || tileW;
    const h = custom.h || tileH;
    const x = origin.originX + (tx + w * 0.5) * TILE_SIZE;
    const y = origin.originY + (ty + h * 0.5) * TILE_SIZE;
    const padOffsetY = Math.round(h * TILE_SIZE * 0.5);
    return {
      x,
      y,
      padX: x,
      padY: y + padOffsetY,
      tx,
      ty,
      tileW: w,
      tileH: h,
    };
  }

  const centerTile = worldToTile(origin, def.x, def.y);
  const tx = centerTile.tx - Math.floor((tileW - 1) / 2);
  const ty = centerTile.ty - Math.floor((tileH - 1) / 2);
  return {
    x: def.x,
    y: def.y,
    padX: def.padX,
    padY: def.padY,
    tx,
    ty,
    tileW,
    tileH,
  };
}
