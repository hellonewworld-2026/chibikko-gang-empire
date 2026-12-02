import { describe, it, expect, vi } from 'vitest';
import {
  LEGACY_SAVE_KEY_V1,
  SAVE_KEY_V2,
  clearSaveFromStorage,
  createDefaultSaveV2,
  loadSaveFromStorage,
  migrateV1ToV2,
  parseAndMigrateSave,
  sanitizeSaveV2,
  writeSaveToStorage,
} from './save';
import type { SaveSchemaV2, StorageLike } from './save';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

const ALL_12_LEGACY_FACILITY_IDS = [
  'lemonade_stand',
  'wood_shed',
  'henchman_1',
  'pizza_stand',
  'turret_west',
  'arcade_corner',
  'henchman_2',
  'bodyguard_post',
  'soda_factory',
  'turret_east',
  'henchman_3',
  'gold_vault',
] as const;

describe('SaveSchemaV2 & v1 migration', () => {
  describe('createDefaultSaveV2', () => {
    it('creates a clean schemaVersion 2 default payload', () => {
      const def = createDefaultSaveV2();
      expect(def.schemaVersion).toBe(2);
      expect(def.activeStageId).toBe('stage1_snowlot');
      expect(def.inventory).toEqual({ wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 0 });
      expect(def.carriedStack).toEqual([]);
      expect(def.hp).toBe(100);
      expect(def.warmth).toBe(100);
      expect(def.upgrades).toEqual({ speed: 0, carry: 0, power: 0, income: 0 });
      expect(def.unlockedTechIds).toEqual([]);
      expect(def.hqLevel).toBe(1);
      expect(def.hqPaid).toEqual({});
      expect(def.clearedObstacleIds).toEqual([]);
      expect(def.empire).toEqual({
        scores: { commerce: 0, combat: 0, industry: 0, science: 0, culture: 0 },
        chosenPerks: [],
        dominantPath: null,
      });
      expect(def.dayTime).toBe(0);
      expect(def.feverMeter).toBe(0);
      expect(def.facilities).toEqual({});
      expect(def.totalCashEarned).toBe(0);
      expect(def.victoryShown).toBe(false);
      expect(def.endlessMode).toBe(false);
    });

    it('returns independent instances on each call', () => {
      const a = createDefaultSaveV2();
      const b = createDefaultSaveV2();
      a.inventory.wood = 99;
      a.carriedStack.push('wood');
      a.empire.scores.commerce = 10;
      expect(b.inventory.wood).toBe(0);
      expect(b.carriedStack).toEqual([]);
      expect(b.empire.scores.commerce).toBe(0);
    });
  });

  describe('SaveSchemaV2 round-trip storage', () => {
    it('serializes and restores a full rich v2 save losslessly', () => {
      const storage = createMemoryStorage();
      const save: SaveSchemaV2 = {
        schemaVersion: 2,
        activeStageId: 'stage1_snowlot',
        inventory: { wood: 140, stone: 0, meat: 0, fur: 0, scrap: 48, ice: 22, cash: 3250 },
        carriedStack: ['wood', 'scrap', 'ice', 'wood'],
        hp: 84.5,
        warmth: 62.25,
        upgrades: { speed: 4, carry: 3, power: 5, income: 6 },
        unlockedTechIds: ['fire_craft', 'iron_forging', 'power_tools', 'plasma_mining'],
        hqLevel: 6,
        hqPaid: { wood: 20, scrap: 15, cash: 500 },
        clearedObstacleIds: ['obs_snow_nw', 'obs_rubble_w', 'obs_ice_nw'],
        empire: {
          scores: { commerce: 4, combat: 2, industry: 5, science: 9, culture: 3 },
          chosenPerks: [
            { tier: 1, path: 'science' },
            { tier: 2, path: 'industry' },
            { tier: 3, path: 'science' },
          ],
          dominantPath: 'science',
        },
        dayTime: 92.5,
        feverMeter: 78.4,
        facilities: {
          lemonade_stand: {
            built: true,
            paid: { wood: 8, cash: 0 },
            pendingCash: 45.5,
            pendingWood: 0,
          },
          gold_vault: {
            built: true,
            paid: { wood: 42, scrap: 12, cash: 290 },
            pendingCash: 312.75,
            pendingWood: 0,
          },
        },
        totalCashEarned: 18400,
        victoryShown: true,
        endlessMode: true,
      };

      expect(writeSaveToStorage(save, storage)).toBe(true);
      expect(storage.data.has(SAVE_KEY_V2)).toBe(true);

      const loaded = loadSaveFromStorage(storage);
      expect(loaded).toEqual(save);
    });
  });

  describe('v1 -> v2 lossless migration', () => {
    it('migrates all 12 legacy facilities, upgrades, HQ level 5, and resources verbatim', () => {
      const v1Facilities: Record<string, unknown> = {};
      ALL_12_LEGACY_FACILITY_IDS.forEach((id, index) => {
        v1Facilities[id] = {
          built: index < 8,
          paidWood: index * 3 + 2,
          paidCash: index * 10,
          pendingCash: index * 4.5,
          pendingWood: id === 'wood_shed' ? 6.25 : 0,
        };
      });
      v1Facilities['legacy_unknown_shop'] = {
        built: true,
        paidWood: 10,
        paidCash: 10,
        pendingCash: 5,
        pendingWood: 0,
      };

      const v1Fixture = {
        wood: 62, // derived stashWood + carriedWood (must NOT be double-counted)
        stashWood: 50,
        carriedWood: 12,
        cash: 480,
        totalCashEarned: 3920,
        hqLevel: 5,
        hqPaidWood: 15,
        hqPaidCash: 120,
        victoryShown: true,
        endlessMode: true,
        upgrades: { speed: 3, carry: 2, power: 4, income: 1 },
        facilities: v1Facilities,
      };

      const migrated = migrateV1ToV2(v1Fixture);

      expect(migrated.schemaVersion).toBe(2);
      expect(migrated.hqLevel).toBe(5);
      expect(migrated.inventory).toEqual({ wood: 50, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 480 });
      expect(migrated.carriedStack).toHaveLength(12);
      expect(migrated.carriedStack.every((item) => item === 'wood')).toBe(true);
      expect(migrated.inventory.wood + migrated.carriedStack.length).toBe(62);
      expect(migrated.hqPaid).toEqual({ wood: 15, cash: 120 });
      expect(migrated.upgrades).toEqual({ speed: 3, carry: 2, power: 4, income: 1 });
      expect(migrated.totalCashEarned).toBe(3920);
      expect(migrated.victoryShown).toBe(true);
      expect(migrated.endlessMode).toBe(true);

      // New v2 fields initialized safely
      expect(migrated.hp).toBe(100);
      expect(migrated.warmth).toBe(100);
      expect(migrated.unlockedTechIds).toEqual([]);
      expect(migrated.clearedObstacleIds).toEqual([]);
      expect(migrated.empire.dominantPath).toBeNull();

      // All 12 legacy facilities preserved & unknown stripped
      for (const id of ALL_12_LEGACY_FACILITY_IDS) {
        expect(migrated.facilities[id]).toBeDefined();
      }
      expect(migrated.facilities['legacy_unknown_shop']).toBeUndefined();
      expect(migrated.facilities['lemonade_stand']).toEqual({
        built: true,
        paid: { wood: 2, cash: 0 },
        pendingCash: 0,
        pendingWood: 0,
      });
      expect(migrated.facilities['wood_shed']).toEqual({
        built: true,
        paid: { wood: 5, cash: 10 },
        pendingCash: 4.5,
        pendingWood: 6.25,
      });
    });

    it('overflows excess v1 carriedWood into inventory.wood with zero wood loss', () => {
      // carry upgrade 0 -> derived maxCarry = 14 + 0 * 6 = 14
      const migrated = migrateV1ToV2({
        hqLevel: 2,
        stashWood: 50,
        carriedWood: 20,
        cash: 100,
        upgrades: { speed: 0, carry: 0, power: 0, income: 0 },
      });

      expect(migrated.carriedStack).toHaveLength(14);
      expect(migrated.inventory.wood).toBe(56); // 50 + (20 - 14)
      expect(migrated.inventory.wood + migrated.carriedStack.length).toBe(70);
    });

    it('preserves legacy wood when stashWood and carriedWood are null or non-numeric', () => {
      const migrated = migrateV1ToV2({
        hqLevel: 2,
        wood: 77,
        stashWood: null,
        carriedWood: null,
      });

      expect(migrated.hqLevel).toBe(2);
      expect(migrated.inventory.wood).toBe(77);
      expect(migrated.carriedStack).toEqual([]);
    });

    it('respects explicit maxCarryOverride and caps extreme carriedWood safely', () => {
      const migrated = migrateV1ToV2(
        {
          hqLevel: 3,
          stashWood: 10,
          carriedWood: 100_000,
          upgrades: { speed: 0, carry: 1, power: 0, income: 0 },
        },
        10
      );

      expect(migrated.carriedStack).toHaveLength(10);
      expect(migrated.inventory.wood).toBe(100_000); // 10 + 99_990
      expect(migrated.inventory.wood + migrated.carriedStack.length).toBe(100_010);
    });

    it('clamps out-of-range v1 hqLevel into 1..6 while keeping 1..5 verbatim', () => {
      expect(migrateV1ToV2({ hqLevel: 1 }).hqLevel).toBe(1);
      expect(migrateV1ToV2({ hqLevel: 5 }).hqLevel).toBe(5);
      expect(migrateV1ToV2({ hqLevel: 0 }).hqLevel).toBe(1);
      expect(migrateV1ToV2({ hqLevel: -4 }).hqLevel).toBe(1);
      expect(migrateV1ToV2({ hqLevel: 99 }).hqLevel).toBe(6);
      expect(migrateV1ToV2({ hqLevel: Number.NaN }).hqLevel).toBe(1);
    });

    it('loads and auto-persists migrated v2 when only LEGACY_SAVE_KEY_V1 exists', () => {
      const storage = createMemoryStorage({
        [LEGACY_SAVE_KEY_V1]: JSON.stringify({
          hqLevel: 3,
          stashWood: 25,
          carriedWood: 5,
          cash: 210,
          totalCashEarned: 700,
          hqPaidWood: 4,
          hqPaidCash: 10,
          victoryShown: false,
          endlessMode: false,
          upgrades: { speed: 1, carry: 0, power: 1, income: 0 },
          facilities: {
            lemonade_stand: {
              built: true,
              paidWood: 8,
              paidCash: 0,
              pendingCash: 12,
              pendingWood: 0,
            },
          },
        }),
      });

      const loaded = loadSaveFromStorage(storage);
      expect(loaded).not.toBeNull();
      expect(loaded?.schemaVersion).toBe(2);
      expect(loaded?.hqLevel).toBe(3);
      expect(loaded?.inventory.wood).toBe(25);
      expect(loaded?.carriedStack).toHaveLength(5);
      expect(loaded?.facilities['lemonade_stand']?.built).toBe(true);
      expect(storage.data.has(SAVE_KEY_V2)).toBe(true);
    });

    it('prefers valid v2 save over legacy v1 when both exist', () => {
      const v2 = createDefaultSaveV2();
      v2.hqLevel = 4;
      v2.inventory.cash = 999;

      const parsed = parseAndMigrateSave(
        JSON.stringify(v2),
        JSON.stringify({ hqLevel: 1, cash: 5 })
      );
      expect(parsed?.hqLevel).toBe(4);
      expect(parsed?.inventory.cash).toBe(999);
    });

    it('falls back to valid v1 save when v2 JSON is corrupted', () => {
      const parsed = parseAndMigrateSave(
        '{corrupted_json',
        JSON.stringify({ hqLevel: 2, stashWood: 12, carriedWood: 3, cash: 40 })
      );
      expect(parsed?.schemaVersion).toBe(2);
      expect(parsed?.hqLevel).toBe(2);
      expect(parsed?.inventory.wood).toBe(12);
      expect(parsed?.carriedStack).toHaveLength(3);
    });
  });

  describe('corruption recovery & sanitization', () => {
    it('returns null for malformed JSON or empty inputs without throwing', () => {
      expect(parseAndMigrateSave(null)).toBeNull();
      expect(parseAndMigrateSave('')).toBeNull();
      expect(parseAndMigrateSave('{bad json')).toBeNull();
      expect(parseAndMigrateSave('null')).toBeNull();
      expect(parseAndMigrateSave('[]')).toBeNull();
      expect(parseAndMigrateSave('42')).toBeNull();
      expect(parseAndMigrateSave('{}', '{also bad')).toBeNull();
      expect(parseAndMigrateSave(null, JSON.stringify({ hqLevel: 'two' }))).toBeNull();
    });

    it('handles non-object input in migrateV1ToV2 and sanitizeSaveV2 safely', () => {
      expect(migrateV1ToV2(null)).toEqual(createDefaultSaveV2());
      expect(migrateV1ToV2('invalid')).toEqual(createDefaultSaveV2());
      expect(sanitizeSaveV2(undefined)).toEqual(createDefaultSaveV2());
      expect(sanitizeSaveV2([1, 2, 3])).toEqual(createDefaultSaveV2());
    });

    it('clamps negative, NaN, and Infinity values and strips unknown IDs', () => {
      const dirty = {
        schemaVersion: 2,
        activeStageId: '   ',
        inventory: {
          wood: -50,
          scrap: Number.NaN,
          ice: Number.POSITIVE_INFINITY,
          cash: 123.9,
        },
        carriedStack: ['wood', 'cash', 'diamond', 'scrap', 42, 'ice'],
        hp: -10,
        warmth: 250,
        upgrades: { speed: -2, carry: 99, power: Number.NaN, income: 3.8 },
        unlockedTechIds: ['fire_craft', 'unknown_tech', 'fire_craft', 'plasma_mining'],
        hqLevel: 999,
        hqPaid: { wood: -5, scrap: 7.9, fake_item: 50 },
        clearedObstacleIds: ['obs_1', '', 123, 'obs_1', 'obs_2'],
        empire: {
          scores: {
            commerce: -5,
            combat: Number.NaN,
            industry: Number.POSITIVE_INFINITY,
            science: 4.5,
            culture: 2,
          },
          chosenPerks: [
            { tier: 1, path: 'science' },
            { tier: 1, path: 'combat' }, // duplicate tier ignored
            { tier: 4, path: 'commerce' }, // invalid tier ignored
            { tier: 2, path: 'invalid_path' },
          ],
          dominantPath: 'not_a_path',
        },
        dayTime: 165, // wraps modulo 150 -> 15
        feverMeter: 180,
        facilities: {
          lemonade_stand: {
            built: 1,
            paid: { wood: -4, cash: 12.7, invalid: 99 },
            pendingCash: Number.NaN,
            pendingWood: -8,
          },
          unknown_building: {
            built: true,
            paid: { wood: 10 },
            pendingCash: 99,
            pendingWood: 0,
          },
        },
        totalCashEarned: Number.NEGATIVE_INFINITY,
        victoryShown: 1,
        endlessMode: 0,
      };

      const clean = sanitizeSaveV2(dirty);

      expect(clean.activeStageId).toBe('stage1_snowlot');
      expect(clean.inventory).toEqual({ wood: 0, stone: 0, meat: 0, fur: 0, scrap: 0, ice: 0, cash: 123 });
      expect(clean.carriedStack).toEqual(['wood', 'scrap', 'ice']);
      expect(clean.hp).toBe(0);
      expect(clean.warmth).toBe(100);
      expect(clean.upgrades).toEqual({ speed: 0, carry: 8, power: 0, income: 3 });
      expect(clean.unlockedTechIds).toEqual(['fire_craft', 'plasma_mining']);
      expect(clean.hqLevel).toBe(6);
      expect(clean.hqPaid).toEqual({ wood: 0, scrap: 7 });
      expect(clean.clearedObstacleIds).toEqual(['obs_1', 'obs_2']);
      expect(clean.empire).toEqual({
        scores: { commerce: 0, combat: 0, industry: 0, science: 4.5, culture: 2 },
        chosenPerks: [{ tier: 1, path: 'science' }],
        dominantPath: null,
      });
      expect(clean.dayTime).toBe(15);
      expect(clean.feverMeter).toBe(100);
      expect(Object.keys(clean.facilities)).toEqual(['lemonade_stand']);
      expect(clean.facilities['lemonade_stand']).toEqual({
        built: true,
        paid: { wood: 0, cash: 12 },
        pendingCash: 0,
        pendingWood: 0,
      });
      expect(clean.totalCashEarned).toBe(0);
      expect(clean.victoryShown).toBe(true);
      expect(clean.endlessMode).toBe(false);
    });
  });

  describe('StorageLike error resilience & clearSaveFromStorage', () => {
    it('returns false without throwing on QuotaExceededError during write', () => {
      const throwingStorage: StorageLike = {
        getItem: vi.fn(() => null),
        setItem: vi.fn(() => {
          throw new Error('QuotaExceededError');
        }),
        removeItem: vi.fn(),
      };

      expect(writeSaveToStorage(createDefaultSaveV2(), throwingStorage)).toBe(false);
      expect(throwingStorage.setItem).toHaveBeenCalledWith(SAVE_KEY_V2, expect.any(String));
    });

    it('returns null without throwing on SecurityError during load', () => {
      const throwingStorage: StorageLike = {
        getItem: vi.fn(() => {
          throw new Error('SecurityError');
        }),
        setItem: vi.fn(),
        removeItem: vi.fn(),
      };

      expect(loadSaveFromStorage(throwingStorage)).toBeNull();
    });

    it('removes both v2 and legacy v1 keys on clearSaveFromStorage', () => {
      const storage = createMemoryStorage({
        [SAVE_KEY_V2]: JSON.stringify(createDefaultSaveV2()),
        [LEGACY_SAVE_KEY_V1]: JSON.stringify({ hqLevel: 4, cash: 300 }),
      });

      expect(clearSaveFromStorage(storage)).toBe(true);
      expect(storage.data.has(SAVE_KEY_V2)).toBe(false);
      expect(storage.data.has(LEGACY_SAVE_KEY_V1)).toBe(false);
      expect(loadSaveFromStorage(storage)).toBeNull();
    });

    it('returns false without throwing when removeItem throws', () => {
      const throwingStorage: StorageLike = {
        getItem: vi.fn(() => null),
        setItem: vi.fn(),
        removeItem: vi.fn(() => {
          throw new Error('SecurityError');
        }),
      };

      expect(clearSaveFromStorage(throwingStorage)).toBe(false);
    });
  });
});
