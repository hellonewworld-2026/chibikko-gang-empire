export interface ObjectPoolOptions<T> {
  readonly factory: () => T;
  readonly reset?: (item: T) => void;
  readonly initialSize?: number;
  readonly maxCapacity?: number;
}

export class ObjectPool<T> {
  private readonly factory: () => T;
  private readonly reset: ((item: T) => void) | undefined;
  private readonly maxCapacity: number;
  private readonly freeList: T[] = [];
  private readonly activeSet = new Set<T>();

  public constructor(options: ObjectPoolOptions<T>) {
    this.factory = options.factory;
    this.reset = options.reset;
    this.maxCapacity =
      options.maxCapacity !== undefined &&
      Number.isFinite(options.maxCapacity) &&
      options.maxCapacity >= 0
        ? Math.floor(options.maxCapacity)
        : Number.POSITIVE_INFINITY;

    const initial =
      options.initialSize !== undefined &&
      Number.isFinite(options.initialSize) &&
      options.initialSize > 0
        ? Math.min(Math.floor(options.initialSize), this.maxCapacity)
        : 0;

    for (let i = 0; i < initial; i++) {
      this.freeList.push(this.factory());
    }
  }

  public acquire(): T {
    const item = this.freeList.length > 0 ? (this.freeList.pop() as T) : this.factory();
    this.activeSet.add(item);
    return item;
  }

  /**
   * Releases an active pooled item back to the pool.
   * Returns `false` if the item is not currently active (prevents duplicate-release corruption).
   */
  public release(item: T): boolean {
    if (!this.activeSet.has(item)) {
      return false;
    }
    this.activeSet.delete(item);
    this.reset?.(item);
    if (this.freeList.length < this.maxCapacity) {
      this.freeList.push(item);
    }
    return true;
  }

  public releaseAll(): void {
    for (const item of this.activeSet) {
      this.reset?.(item);
      if (this.freeList.length < this.maxCapacity) {
        this.freeList.push(item);
      }
    }
    this.activeSet.clear();
  }

  public get activeCount(): number {
    return this.activeSet.size;
  }

  public get availableCount(): number {
    return this.freeList.length;
  }

  public get capacity(): number {
    return this.activeSet.size + this.freeList.length;
  }
}
