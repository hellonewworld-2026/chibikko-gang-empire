export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;
export const MAX_SUBSTEPS_PER_FRAME = 5;

export type FrameRequestFn = (callback: (now: number) => void) => number;
export type FrameCancelFn = (handle: number) => void;
export type NowFn = () => number;

export interface GameLoopOptions {
  readonly onFixedStep: (dt: number) => void;
  readonly onRender?: (alpha: number, frameDt: number) => void;
  readonly fixedDt?: number;
  readonly maxFrameDt?: number;
  readonly maxSubsteps?: number;
  readonly requestFrame?: FrameRequestFn;
  readonly cancelFrame?: FrameCancelFn;
  readonly now?: NowFn;
}

function defaultRequestFrame(callback: (now: number) => void): number {
  return globalThis.requestAnimationFrame(callback);
}

function defaultCancelFrame(handle: number): void {
  globalThis.cancelAnimationFrame(handle);
}

function defaultNow(): number {
  return globalThis.performance.now();
}

export class GameLoop {
  private readonly onFixedStep: (dt: number) => void;
  private readonly onRender: ((alpha: number, frameDt: number) => void) | undefined;
  private readonly fixedDt: number;
  private readonly maxFrameDt: number;
  private readonly maxSubsteps: number;
  private readonly requestFrame: FrameRequestFn;
  private readonly cancelFrame: FrameCancelFn;
  private readonly now: NowFn;

  private running = false;
  private rafHandle: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;

  public constructor(options: GameLoopOptions) {
    this.onFixedStep = options.onFixedStep;
    this.onRender = options.onRender;
    this.fixedDt =
      options.fixedDt !== undefined && Number.isFinite(options.fixedDt) && options.fixedDt > 0
        ? options.fixedDt
        : FIXED_DT;
    this.maxFrameDt =
      options.maxFrameDt !== undefined &&
      Number.isFinite(options.maxFrameDt) &&
      options.maxFrameDt > 0
        ? options.maxFrameDt
        : MAX_FRAME_DT;
    this.maxSubsteps =
      options.maxSubsteps !== undefined &&
      Number.isFinite(options.maxSubsteps) &&
      options.maxSubsteps >= 1
        ? Math.floor(options.maxSubsteps)
        : MAX_SUBSTEPS_PER_FRAME;
    this.requestFrame = options.requestFrame ?? defaultRequestFrame;
    this.cancelFrame = options.cancelFrame ?? defaultCancelFrame;
    this.now = options.now ?? defaultNow;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.accumulator = 0;
    this.lastTimestamp = this.now();
    this.rafHandle = this.requestFrame(this.tick);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafHandle !== null) {
      this.cancelFrame(this.rafHandle);
      this.rafHandle = null;
    }
    this.accumulator = 0;
  }

  public isRunning(): boolean {
    return this.running;
  }

  /**
   * Advances the fixed-timestep accumulator manually by `elapsedSeconds`.
   * Useful for deterministic headless tests. Returns number of fixed substeps executed.
   */
  public stepManual(elapsedSeconds: number): number {
    const safeElapsed = Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 ? elapsedSeconds : 0;
    const frameDt = Math.min(this.maxFrameDt, safeElapsed);
    this.accumulator += frameDt;

    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < this.maxSubsteps) {
      this.onFixedStep(this.fixedDt);
      this.accumulator -= this.fixedDt;
      steps += 1;
    }

    if (steps >= this.maxSubsteps && this.accumulator >= this.fixedDt) {
      // Drop surplus time to prevent spiral-of-death
      this.accumulator = 0;
    }

    const alpha = Math.max(0, Math.min(1, this.accumulator / this.fixedDt));
    this.onRender?.(alpha, frameDt);
    return steps;
  }

  private readonly tick = (timestamp: number): void => {
    if (!this.running) return;
    this.rafHandle = null;

    try {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;

      const safeDt = Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0;
      const frameDt = Math.min(this.maxFrameDt, safeDt);
      this.accumulator += frameDt;

      let steps = 0;
      while (this.running && this.accumulator >= this.fixedDt && steps < this.maxSubsteps) {
        try {
          this.onFixedStep(this.fixedDt);
        } catch (err) {
          console.error('[GameLoop] Fixed step error recovered:', err);
          this.accumulator = 0;
          break;
        }
        if (!this.running) break;
        this.accumulator -= this.fixedDt;
        steps += 1;
      }

      if (steps >= this.maxSubsteps && this.accumulator >= this.fixedDt) {
        this.accumulator = 0;
      }

      if (this.running) {
        const alpha = Math.max(0, Math.min(1, this.accumulator / this.fixedDt));
        try {
          this.onRender?.(alpha, frameDt);
        } catch (err) {
          console.error('[GameLoop] Render error recovered:', err);
        }
      }
    } finally {
      if (this.running) {
        this.rafHandle = this.requestFrame(this.tick);
      }
    }
  };
}

export function createGameLoop(options: GameLoopOptions): GameLoop {
  return new GameLoop(options);
}
