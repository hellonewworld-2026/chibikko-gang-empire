import { describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../sim/state';
import { GroundCache } from './groundCache';

function createMockCtx(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    setLineDash: vi.fn(),
    createPattern: vi.fn(() => null),
    createRadialGradient: vi.fn(() => grad),
  } as unknown as CanvasRenderingContext2D;
}

describe('GroundCache (mobile-safe viewport-culled realistic terrain)', () => {
  it('renders directly with base fills across all 6 Eras without relying on a 2000x1500 offscreen canvas', () => {
    const cache = new GroundCache();
    const state = createInitialState();

    for (const era of [1, 2, 3, 4, 5, 6] as const) {
      state.hqLevel = era;
      state.groundCacheDirty = true;
      const ctx = createMockCtx();

      expect(() =>
        cache.draw(ctx, state, {
          minX: state.stage.hqX - 400,
          minY: state.stage.hqY - 300,
          maxX: state.stage.hqX + 400,
          maxY: state.stage.hqY + 300,
        })
      ).not.toThrow();

      expect(state.groundCacheDirty).toBe(false);
      // Always draws snowfield background and unlocked terrain fills directly on the active ctx
      expect(ctx.fillRect).toHaveBeenCalled();
      expect(ctx.fill).toHaveBeenCalled();
    }
  });

  it('recovers cleanly after invalidate() (simulating mobile Chrome visibilitychange / contextrestored)', () => {
    const cache = new GroundCache();
    const state = createInitialState();
    const ctx = createMockCtx();

    cache.draw(ctx, state, { minX: 400, minY: 400, maxX: 1400, maxY: 1100 });
    cache.invalidate();
    expect(() =>
      cache.draw(ctx, state, { minX: 400, minY: 400, maxX: 1400, maxY: 1100 })
    ).not.toThrow();
    expect(ctx.fillRect).toHaveBeenCalled();
  });
});
