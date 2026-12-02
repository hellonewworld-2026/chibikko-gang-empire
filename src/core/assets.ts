export type SpriteSource = 'nano_banana' | 'blender_colab';

export type SpriteCategory =
  | 'boss'
  | 'ally'
  | 'enemy'
  | 'mob'
  | 'ui'
  | 'hq'
  | 'doctrine'
  | 'facility'
  | 'node'
  | 'obstacle'
  | 'item'
  | 'env';

export interface SpriteSheetMeta {
  readonly cols: number;
  readonly rows: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly directions: number;
  readonly framesPerDir: number;
}

export interface SpriteManifestEntry {
  readonly id: string;
  readonly path: string;
  readonly category: SpriteCategory | string;
  readonly source: SpriteSource | string;
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly facingDefault?: 1 | -1;
  readonly sheet?: SpriteSheetMeta;
}

export interface SpriteManifestSourceMeta {
  readonly count: number;
  readonly updatedAt: string | null;
  readonly blenderVersion?: string;
}

export interface SpriteManifest {
  readonly schemaVersion: number;
  readonly generatedAt?: string;
  readonly basePath: string;
  readonly sources?: Record<string, SpriteManifestSourceMeta>;
  readonly sprites: Record<string, SpriteManifestEntry>;
}

export interface LoadedSprite {
  readonly id: string;
  readonly image: HTMLImageElement;
  readonly entry: SpriteManifestEntry;
}

export const DEFAULT_SPRITE_MANIFEST_URL = './assets/sprites/manifest.json';

export const ESSENTIAL_ERA1_SPRITE_IDS: readonly string[] = [
  'boss_lv1',
  'hq_era1',
  'node_fallen_branch',
  'ally_pochi',
  'facility_straw_tent',
  'facility_branch_camp',
  'node_stone_outcrop',
  'ally_tama',
  'facility_stone_quarry',
  'item_wood',
];

const SECONDARY_ERA1_PREFIXES = ['ally_', 'enemy_', 'animal_', 'facility_', 'node_', 'obstacle_', 'env_', 'item_'] as const;

const MAX_IMAGE_RETRIES = 3;
const RETRY_DELAYS_MS = [350, 1100, 2400] as const;

function joinAssetUrl(basePath: string, relativePath: string, cacheBust?: string): string {
  let url: string;
  if (/^(https?:)?\/\//.test(relativePath)) {
    url = relativePath;
  } else {
    const cleanRel = relativePath.replace(/^\/+/, '');
    const cleanBase = basePath.startsWith('./')
      ? basePath
      : `./${basePath.replace(/^\/+/, '')}`;
    const normalizedBase = cleanBase.endsWith('/') ? cleanBase : `${cleanBase}/`;
    url = `${normalizedBase}${cleanRel}`;
  }
  if (cacheBust) {
    url += (url.includes('?') ? '&' : '?') + cacheBust;
  }
  return url;
}

function isValidManifest(value: unknown): value is SpriteManifest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  if (typeof obj['basePath'] !== 'string') return false;
  if (typeof obj['sprites'] !== 'object' || obj['sprites'] === null || Array.isArray(obj['sprites'])) {
    return false;
  }
  return true;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SpriteAssetManager {
  private readonly manifestUrl: string;
  private manifest: SpriteManifest | null = null;
  private manifestVersionTag = '';
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly loadingPromises = new Map<string, Promise<boolean>>();
  private readonly failedAt = new Map<string, number>();
  private loadPromise: Promise<boolean> | null = null;
  private priorityIds: string[] = [...ESSENTIAL_ERA1_SPRITE_IDS];

  public constructor(manifestUrl = DEFAULT_SPRITE_MANIFEST_URL) {
    this.manifestUrl = manifestUrl;
  }

  public loadManifest(prioritySpriteIds?: readonly string[]): Promise<boolean> {
    if (prioritySpriteIds && prioritySpriteIds.length > 0) {
      const merged = new Set([...prioritySpriteIds, ...ESSENTIAL_ERA1_SPRITE_IDS]);
      this.priorityIds = [...merged];
    }
    if (this.manifest) {
      return Promise.resolve(true);
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }
    this.loadPromise = this.fetchAndPreload().then((ok) => {
      if (!ok) {
        // Allow future retry instead of permanently caching a failed load
        this.loadPromise = null;
      }
      return ok;
    });
    return this.loadPromise;
  }

  /**
   * Waits until the requested essential sprites have loaded (or timeout expires),
   * so gameplay starts with real character/world sprites instead of fallback shapes.
   */
  public async waitForSprites(ids: readonly string[], timeoutMs = 3500): Promise<void> {
    const manifestOk = await Promise.race([
      this.loadManifest(ids),
      delay(timeoutMs).then(() => false),
    ]);
    if (!manifestOk || !this.manifest || typeof Image === 'undefined') {
      return;
    }

    const waiters: Promise<boolean>[] = [];
    for (const id of ids) {
      if (this.manifest.sprites[id]) {
        waiters.push(this.ensureLoaded(id, true));
      }
    }
    if (waiters.length === 0) return;

    await Promise.race([
      Promise.allSettled(waiters),
      delay(timeoutMs),
    ]);
  }

  public getSprite(id: string): LoadedSprite | null {
    if (!this.manifest) return null;
    const entry = this.manifest.sprites[id];
    if (!entry) return null;

    const image = this.images.get(id);
    if (image && image.complete && image.naturalWidth > 0) {
      return { id, image, entry };
    }

    // Trigger on-demand loading if not yet started or after retry cooldown
    if (!this.loadingPromises.has(id) && typeof Image !== 'undefined') {
      const lastFail = this.failedAt.get(id);
      if (lastFail === undefined || Date.now() - lastFail > 8000) {
        void this.ensureLoaded(id, true);
      }
    }
    return null;
  }

  public hasManifest(): boolean {
    return this.manifest !== null;
  }

  public getManifest(): SpriteManifest | null {
    return this.manifest;
  }

  public getTotalCount(): number {
    return this.manifest ? Object.keys(this.manifest.sprites).length : 0;
  }

  public getLoadedCount(): number {
    let count = 0;
    for (const img of this.images.values()) {
      if (img.complete && img.naturalWidth > 0) {
        count += 1;
      }
    }
    return count;
  }

  private async fetchAndPreload(): Promise<boolean> {
    if (typeof fetch !== 'function') {
      return false;
    }

    let data: unknown = null;
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const url = attempt === 0 ? this.manifestUrl : `${this.manifestUrl}?r=${attempt}`;
        const response = await fetch(url, { cache: 'no-cache' });
        if (response.ok) {
          data = await response.json();
          break;
        }
      } catch {
        // Retry with short backoff
      }
      if (attempt < 2) {
        await delay(RETRY_DELAYS_MS[attempt]);
      }
    }

    if (!isValidManifest(data)) {
      return false;
    }

    this.manifest = data;
    this.manifestVersionTag = data.generatedAt
      ? `v=${encodeURIComponent(data.generatedAt.slice(0, 19))}`
      : '';

    if (typeof Image !== 'undefined') {
      void this.preloadInPriorityTiers(data);
    }

    return true;
  }

  private async preloadInPriorityTiers(manifest: SpriteManifest): Promise<void> {
    const allKeys = Object.keys(manifest.sprites);
    const tier0Set = new Set(this.priorityIds.filter((id) => id in manifest.sprites));
    const tier1: string[] = [];
    const tier2: string[] = [];

    for (const key of allKeys) {
      if (tier0Set.has(key)) continue;
      if (key === 'ui_title_keyart') continue; // Already loaded by <img> in title overlay
      const isSecondaryEra1 =
        SECONDARY_ERA1_PREFIXES.some((prefix) => key.startsWith(prefix)) &&
        !key.startsWith('mob_');
      if (isSecondaryEra1) {
        tier1.push(key);
      } else {
        tier2.push(key);
      }
    }

    // Tier 0: Essential opening sprites (boss, bonfire, branches, 1st ally) — exclusive bandwidth!
    await Promise.allSettled([...tier0Set].map((id) => this.ensureLoaded(id, true)));

    // Tier 1: Remaining Era 1 facilities, allies, enemies, nodes in small batches
    await this.loadBatch(tier1, 6, false);

    // Tier 2: Era 2-6 bosses, HQs, mobs, doctrines lazily in small background batches
    await this.loadBatch(tier2, 4, false);
  }

  private async loadBatch(ids: readonly string[], concurrency: number, highPriority: boolean): Promise<void> {
    for (let i = 0; i < ids.length; i += concurrency) {
      const slice = ids.slice(i, i + concurrency);
      await Promise.allSettled(slice.map((id) => this.ensureLoaded(id, highPriority)));
    }
  }

  private ensureLoaded(id: string, highPriority: boolean): Promise<boolean> {
    const existing = this.images.get(id);
    if (existing && existing.complete && existing.naturalWidth > 0) {
      return Promise.resolve(true);
    }
    const inflight = this.loadingPromises.get(id);
    if (inflight) {
      return inflight;
    }
    const entry = this.manifest?.sprites[id];
    if (!this.manifest || !entry || typeof entry.path !== 'string' || entry.path.length === 0) {
      return Promise.resolve(false);
    }

    const basePath = this.manifest.basePath;
    const promise = this.loadImageWithRetry(id, basePath, entry.path, highPriority).finally(() => {
      this.loadingPromises.delete(id);
    });
    this.loadingPromises.set(id, promise);
    return promise;
  }

  private async loadImageWithRetry(
    id: string,
    basePath: string,
    relativePath: string,
    highPriority: boolean
  ): Promise<boolean> {
    for (let attempt = 0; attempt <= MAX_IMAGE_RETRIES; attempt++) {
      const bust =
        attempt === 0
          ? this.manifestVersionTag || undefined
          : `${this.manifestVersionTag ? `${this.manifestVersionTag}&` : ''}r=${attempt}`;
      const url = joinAssetUrl(basePath, relativePath, bust);
      const ok = await this.loadSingleImage(id, url, highPriority);
      if (ok) {
        this.failedAt.delete(id);
        return true;
      }
      if (attempt < MAX_IMAGE_RETRIES) {
        await delay(RETRY_DELAYS_MS[attempt] ?? 2000);
      }
    }
    this.failedAt.set(id, Date.now());
    return false;
  }

  private loadSingleImage(id: string, url: string, highPriority: boolean): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const img = new Image();
        img.decoding = highPriority ? 'sync' : 'async';
        if (highPriority && 'fetchPriority' in img) {
          (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
        }
        let settled = false;
        const finish = (ok: boolean): void => {
          if (settled) return;
          settled = true;
          if (!ok) {
            if (this.images.get(id) === img) {
              this.images.delete(id);
            }
          }
          resolve(ok);
        };
        img.onload = () => {
          if (img.naturalWidth > 0) {
            this.images.set(id, img);
            finish(true);
          } else {
            finish(false);
          }
        };
        img.onerror = () => finish(false);
        this.images.set(id, img);
        img.src = url;
        if (img.complete && img.naturalWidth > 0) {
          finish(true);
        }
      } catch {
        resolve(false);
      }
    });
  }
}

export function createSpriteAssetManager(
  manifestUrl = DEFAULT_SPRITE_MANIFEST_URL
): SpriteAssetManager {
  return new SpriteAssetManager(manifestUrl);
}
