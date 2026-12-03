export const JOYSTICK_MAX_RADIUS = 44;
export const JOYSTICK_DEADZONE = 4;
export const JOYSTICK_KNOB_MAX_RADIUS = 38;

const INTERACTIVE_UI_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], .modal-backdrop, .modal-card, .inspect-card, .title-overlay, .hud-top, .hud-bottom, [data-ui-interactive]';

const TAP_MAX_DRAG_PX = 10;
const TAP_MAX_DURATION_MS = 260;

const PREVENT_DEFAULT_CODES: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export interface MoveVector {
  readonly x: number;
  readonly y: number;
}

export interface JoystickVisualState {
  readonly active: boolean;
  readonly originX: number;
  readonly originY: number;
  readonly currentX: number;
  readonly currentY: number;
  readonly knobX: number;
  readonly knobY: number;
  readonly maxRadius: number;
}

export interface InputControllerOptions {
  readonly target: HTMLElement;
  readonly maxRadius?: number;
  readonly deadzone?: number;
  readonly knobMaxRadius?: number;
  readonly shouldIgnorePointer?: (event: PointerEvent) => boolean;
  readonly onPointerEngage?: () => void;
  readonly onCanvasTap?: (clientX: number, clientY: number) => void;
  readonly onKeyDown?: (code: string) => void;
}

export function computeJoystickVector(
  originX: number,
  originY: number,
  currentX: number,
  currentY: number,
  maxRadius = JOYSTICK_MAX_RADIUS,
  deadzone = JOYSTICK_DEADZONE
): MoveVector {
  const dx = currentX - originX;
  const dy = currentY - originY;
  const dist = Math.hypot(dx, dy);
  if (
    !Number.isFinite(dist) ||
    dist <= 0 ||
    dist <= deadzone ||
    !Number.isFinite(maxRadius) ||
    maxRadius <= 0
  ) {
    return { x: 0, y: 0 };
  }
  const strength = Math.min(1, dist / maxRadius);
  return {
    x: (dx / dist) * strength,
    y: (dy / dist) * strength,
  };
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function isInteractiveUiTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest(INTERACTIVE_UI_SELECTOR) !== null;
}

export class InputController {
  private readonly target: HTMLElement;
  private readonly maxRadius: number;
  private readonly deadzone: number;
  private readonly knobMaxRadius: number;
  private readonly shouldIgnorePointer: ((event: PointerEvent) => boolean) | undefined;
  private readonly onPointerEngage: (() => void) | undefined;
  private readonly onCanvasTap: ((clientX: number, clientY: number) => void) | undefined;
  private readonly onKeyDownCallback: ((code: string) => void) | undefined;

  private readonly keys = new Set<string>();
  private enabled = true;
  private disposed = false;

  private pointerId: number | null = null;
  private pointerDownTime = 0;
  private pointerMaxDrag = 0;
  private joyActive = false;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyCurrX = 0;
  private joyCurrY = 0;
  private joyVecX = 0;
  private joyVecY = 0;

  public constructor(options: InputControllerOptions) {
    this.target = options.target;
    this.maxRadius = options.maxRadius ?? JOYSTICK_MAX_RADIUS;
    this.deadzone = options.deadzone ?? JOYSTICK_DEADZONE;
    this.knobMaxRadius = options.knobMaxRadius ?? JOYSTICK_KNOB_MAX_RADIUS;
    this.shouldIgnorePointer = options.shouldIgnorePointer;
    this.onPointerEngage = options.onPointerEngage;
    this.onCanvasTap = options.onCanvasTap;
    this.onKeyDownCallback = options.onKeyDown;

    this.attach();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.reset();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public reset(): void {
    this.keys.clear();
    this.releaseJoystick();
  }

  public getMoveVector(): MoveVector {
    if (!this.enabled) {
      return { x: 0, y: 0 };
    }

    if (this.joyActive && (Math.abs(this.joyVecX) > 0.04 || Math.abs(this.joyVecY) > 0.04)) {
      return { x: this.joyVecX, y: this.joyVecY };
    }

    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    return { x: mx, y: my };
  }

  public getJoystickVisual(): JoystickVisualState {
    const dx = this.joyCurrX - this.joyOriginX;
    const dy = this.joyCurrY - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    const knobX =
      dist > this.knobMaxRadius
        ? this.joyOriginX + (dx / dist) * this.knobMaxRadius
        : this.joyCurrX;
    const knobY =
      dist > this.knobMaxRadius
        ? this.joyOriginY + (dy / dist) * this.knobMaxRadius
        : this.joyCurrY;

    return {
      active: this.joyActive,
      originX: this.joyOriginX,
      originY: this.joyOriginY,
      currentX: this.joyCurrX,
      currentY: this.joyCurrY,
      knobX,
      knobY,
      maxRadius: this.maxRadius,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.reset();

    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleWindowBlur);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }

    this.target.removeEventListener('pointerdown', this.handlePointerDown);
    this.target.removeEventListener('pointermove', this.handlePointerMove);
    this.target.removeEventListener('pointerup', this.handlePointerEnd);
    this.target.removeEventListener('pointercancel', this.handlePointerEnd);
    this.target.removeEventListener('lostpointercapture', this.handlePointerEnd);
  }

  private attach(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('blur', this.handleWindowBlur);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    this.target.addEventListener('pointerdown', this.handlePointerDown);
    this.target.addEventListener('pointermove', this.handlePointerMove);
    this.target.addEventListener('pointerup', this.handlePointerEnd);
    this.target.addEventListener('pointercancel', this.handlePointerEnd);
    this.target.addEventListener('lostpointercapture', this.handlePointerEnd);
  }

  private releaseJoystick(): void {
    this.joyActive = false;
    this.joyVecX = 0;
    this.joyVecY = 0;
    this.pointerId = null;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (isEditableElement(event.target)) return;
    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }
    this.onKeyDownCallback?.(event.code);
    if (!this.enabled) return;
    this.keys.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly handleWindowBlur = (): void => {
    this.reset();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.reset();
    }
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (!this.enabled) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isInteractiveUiTarget(event.target)) return;
    if (this.shouldIgnorePointer?.(event)) return;

    this.onPointerEngage?.();
    if (this.pointerId !== null) return;

    this.pointerId = event.pointerId;
    this.pointerDownTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.pointerMaxDrag = 0;
    try {
      this.target.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic or non-capturable pointer events
    }

    this.joyActive = true;
    this.joyOriginX = event.clientX;
    this.joyOriginY = event.clientY;
    this.joyCurrX = event.clientX;
    this.joyCurrY = event.clientY;
    this.joyVecX = 0;
    this.joyVecY = 0;
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.joyActive || event.pointerId !== this.pointerId) return;
    this.joyCurrX = event.clientX;
    this.joyCurrY = event.clientY;
    const dragDist = Math.hypot(this.joyCurrX - this.joyOriginX, this.joyCurrY - this.joyOriginY);
    if (dragDist > this.pointerMaxDrag) {
      this.pointerMaxDrag = dragDist;
    }
    const vec = computeJoystickVector(
      this.joyOriginX,
      this.joyOriginY,
      this.joyCurrX,
      this.joyCurrY,
      this.maxRadius,
      this.deadzone
    );
    this.joyVecX = vec.x;
    this.joyVecY = vec.y;
  };

  private readonly handlePointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const duration = now - this.pointerDownTime;
    const endDrag = Math.hypot(event.clientX - this.joyOriginX, event.clientY - this.joyOriginY);
    const maxDrag = Math.max(this.pointerMaxDrag, endDrag);
    const isShortTap =
      event.type === 'pointerup' &&
      maxDrag <= TAP_MAX_DRAG_PX &&
      duration <= TAP_MAX_DURATION_MS;
    const tapX = event.clientX;
    const tapY = event.clientY;

    this.releaseJoystick();

    if (isShortTap && this.enabled && !this.shouldIgnorePointer?.(event)) {
      this.onCanvasTap?.(tapX, tapY);
    }
  };
}
