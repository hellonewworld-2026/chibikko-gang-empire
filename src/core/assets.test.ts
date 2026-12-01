import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSpriteAssetManager } from './assets';

describe('SpriteAssetManager', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('retries manifest fetch on transient failure instead of permanently sticking in fallback mode', async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('transient network drop');
      }
      return {
        ok: true,
        json: async () => ({
          schemaVersion: 1,
          generatedAt: '2026-12-01T23:25:00+00:00',
          basePath: './assets/sprites',
          sprites: {
            boss_lv1: {
              id: 'boss_lv1',
              path: 'boss/boss_lv1_sheet.png',
              category: 'boss',
              source: 'nano_banana',
              width: 640,
              height: 1536,
              anchorX: 0.5,
              anchorY: 0.89,
              displayWidth: 51,
              displayHeight: 61,
            },
          },
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const mgr = createSpriteAssetManager('./assets/sprites/manifest.json');
    const ok = await mgr.loadManifest(['boss_lv1']);
    expect(ok).toBe(true);
    expect(calls).toBe(2);
    expect(mgr.hasManifest()).toBe(true);
    expect(mgr.getTotalCount()).toBe(1);
  });

  it('allows subsequent loadManifest() retry if all initial attempts fail', async () => {
    let fail = true;
    globalThis.fetch = vi.fn(async () => {
      if (fail) {
        return { ok: false, status: 503 } as unknown as Response;
      }
      return {
        ok: true,
        json: async () => ({
          schemaVersion: 1,
          basePath: './assets/sprites',
          sprites: {},
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const mgr = createSpriteAssetManager('./assets/sprites/manifest.json');
    expect(await mgr.loadManifest()).toBe(false);
    expect(mgr.hasManifest()).toBe(false);

    fail = false;
    expect(await mgr.loadManifest()).toBe(true);
    expect(mgr.hasManifest()).toBe(true);
  });
});
