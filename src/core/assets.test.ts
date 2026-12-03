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

  it('validates every entry in public/assets/sprites/manifest.json has valid display size, sheet metadata, and covers all stage facilities', async () => {
    const manifestMod = await import('../../public/assets/sprites/manifest.json');
    const { STAGE_1_SNOWLOT } = await import('../data/stages/stage1_snowlot');

    const raw = (manifestMod.default ?? manifestMod) as {
      sprites: Record<
        string,
        {
          id?: string;
          path?: string;
          displayWidth?: number;
          displayHeight?: number;
          sheet?: { cols?: number; rows?: number; frameWidth?: number; frameHeight?: number };
        }
      >;
    };

    const entries = Object.entries(raw.sprites);
    expect(entries.length).toBeGreaterThanOrEqual(100);

    for (const [key, entry] of entries) {
      expect(entry.id, `id mismatch for ${key}`).toBe(key);
      expect(typeof entry.path, `missing path for ${key}`).toBe('string');
      expect(entry.displayWidth ?? 0, `invalid displayWidth for ${key}`).toBeGreaterThan(0);
      expect(entry.displayHeight ?? 0, `invalid displayHeight for ${key}`).toBeGreaterThan(0);
      if (entry.path!.endsWith('_sheet.png')) {
        expect(entry.sheet?.cols, `missing sheet.cols for ${key}`).toBe(4);
        expect(entry.sheet?.rows, `missing sheet.rows for ${key}`).toBeGreaterThanOrEqual(1);
      }
    }

    for (const fac of STAGE_1_SNOWLOT.facilities) {
      expect(raw.sprites[fac.spriteId], `unregistered facility spriteId: ${fac.spriteId}`).toBeDefined();
    }
  });
});
