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

function joinAssetUrl(basePath: string, relativePath: string): string {
  if (/^(https?:)?\/\//.test(relativePath)) {
    return relativePath;
  }
  const cleanRel = relativePath.replace(/^\/+/, '');
  const cleanBase = basePath.startsWith('./')
    ? basePath
    : `./${basePath.replace(/^\/+/, '')}`;
  const normalizedBase = cleanBase.endsWith('/') ? cleanBase : `${cleanBase}/`;
  return `${normalizedBase}${cleanRel}`;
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

export class SpriteAssetManager {
  private readonly manifestUrl: string;
  private manifest: SpriteManifest | null = null;
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly failedIds = new Set<string>();
  private loadPromise: Promise<boolean> | null = null;

  public constructor(manifestUrl = DEFAULT_SPRITE_MANIFEST_URL) {
    this.manifestUrl = manifestUrl;
  }

  public loadManifest(): Promise<boolean> {
    if (this.loadPromise) {
      return this.loadPromise;
    }
    this.loadPromise = this.fetchAndPreload();
    return this.loadPromise;
  }

  public getSprite(id: string): LoadedSprite | null {
    if (!this.manifest || this.failedIds.has(id)) return null;
    const entry = this.manifest.sprites[id];
    const image = this.images.get(id);
    if (!entry || !image) return null;
    if (!image.complete || image.naturalWidth <= 0) return null;
    return { id, image, entry };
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
    for (const [id, img] of this.images) {
      if (!this.failedIds.has(id) && img.complete && img.naturalWidth > 0) {
        count += 1;
      }
    }
    return count;
  }

  private async fetchAndPreload(): Promise<boolean> {
    if (typeof fetch !== 'function') {
      return false;
    }

    try {
      const response = await fetch(this.manifestUrl);
      if (!response.ok) {
        return false;
      }
      const data: unknown = await response.json();
      if (!isValidManifest(data)) {
        return false;
      }
      this.manifest = data;

      if (typeof Image !== 'undefined') {
        for (const [key, entry] of Object.entries(data.sprites)) {
          if (!entry || typeof entry.path !== 'string' || entry.path.length === 0) {
            continue;
          }
          this.preloadImage(key, joinAssetUrl(data.basePath, entry.path));
        }
      }

      return true;
    } catch {
      return false;
    }
  }

  private preloadImage(id: string, url: string): void {
    try {
      const img = new Image();
      img.decoding = 'async';
      img.onerror = () => {
        this.failedIds.add(id);
        this.images.delete(id);
      };
      this.images.set(id, img);
      img.src = url;
    } catch {
      this.failedIds.add(id);
    }
  }
}

export function createSpriteAssetManager(
  manifestUrl = DEFAULT_SPRITE_MANIFEST_URL
): SpriteAssetManager {
  return new SpriteAssetManager(manifestUrl);
}
