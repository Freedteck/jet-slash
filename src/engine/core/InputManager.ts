import { clamp, CORRIDOR_HALF_WIDTH } from './MathScratch';

export type ActiveInputDevice = 'KEYBOARD' | 'MOUSE' | 'GAMEPAD' | 'TOUCH';

export const KEYBOARD_STRAFE_SPEED = 28.5;
export const GAMEPAD_STRAFE_SPEED = 30.0;
export const MAX_POINTER_CHASE_SPEED = 38.0;
export const GAMEPAD_DEADZONE = 0.16;

export interface GamepadPadSnapshot {
  connected: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value?: number }[];
}

export interface InputManagerOptions {
  corridorHalfWidth?: number;
  onFirstUserGesture?: () => void;
  gamepadProvider?: () => readonly (GamepadPadSnapshot | null)[];
}

/**
 * Simultaneous 4-mode booth input arbiter:
 * 1. Mouse Pointer X tracking (speed-capped at 38 u/s to prevent instant teleporting across lasers)
 * 2. Keyboard Strafe (A/D + ArrowLeft/ArrowRight with instant counter-strafe)
 * 3. Web Gamepad API (USB arcade sticks D-pad + analog sticks + Start/A buttons)
 * 4. Relative Touch Drag anywhere on screen (no finger occlusion over jet)
 */
export class InputManager {
  private readonly halfWidth: number;
  private readonly onFirstGesture?: () => void;
  private readonly gamepadProvider: () => readonly (GamepadPadSnapshot | null)[];

  private activeDevice: ActiveInputDevice = 'KEYBOARD';
  private gestureUnlocked = false;
  private launchQueued = false;

  // Keyboard state
  private leftDown = false;
  private rightDown = false;
  private lastKeyPressed: 'LEFT' | 'RIGHT' | null = null;

  // Pointer & touch targets in world corridor X [-halfWidth, +halfWidth]
  private pointerTargetX = 0;
  private hasPointerTarget = false;

  private activeTouchId: number | null = null;
  private lastTouchClientX = 0;
  private touchVirtualTargetX = 0;

  // Gamepad state
  private gamepadAxisX = 0;
  private prevGamepadLaunchPressed = false;

  private cleanupFns: Array<() => void> = [];

  constructor(options: InputManagerOptions = {}) {
    this.halfWidth = options.corridorHalfWidth ?? CORRIDOR_HALF_WIDTH;
    this.onFirstGesture = options.onFirstUserGesture;
    this.gamepadProvider =
      options.gamepadProvider ??
      (() => {
        if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
          try {
            return navigator.getGamepads() as unknown as readonly (GamepadPadSnapshot | null)[];
          } catch {
            return [];
          }
        }
        return [];
      });
  }

  public getActiveDevice(): ActiveInputDevice {
    return this.activeDevice;
  }

  public attach(element: HTMLElement): void {
    this.detach();

    const isTextEntryFocused = (): boolean => {
      if (typeof document === 'undefined') return false;
      const active = document.activeElement;
      return Boolean(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA'));
    };

    const heldKeys = new Map<string, 'LEFT' | 'RIGHT'>();

    const onKeyDown = (ev: KeyboardEvent) => {
      if (isTextEntryFocused()) return;
      this.markGesture();
      const left = ev.code === 'ArrowLeft' || ev.code === 'KeyA';
      if (left || ev.code === 'ArrowRight' || ev.code === 'KeyD') {
        ev.preventDefault();
        if (!ev.repeat && !heldKeys.has(ev.code)) {
          const dir = left ? 'LEFT' : 'RIGHT';
          heldKeys.set(ev.code, dir);
          this.feedKey(dir, true);
        }
        this.launchQueued = true;
      } else if (ev.code === 'Space' || ev.code === 'Enter') {
        ev.preventDefault();
        this.launchQueued = true;
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      if (!heldKeys.delete(ev.code)) return;
      // Map order preserves the newest still-held press without reactivating the keyboard.
      const remaining = [...heldKeys.values()];
      this.leftDown = remaining.includes('LEFT');
      this.rightDown = remaining.includes('RIGHT');
      this.lastKeyPressed = remaining.at(-1) ?? null;
    };

    const onMouseMove = (ev: MouseEvent) => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0) return;
      const normMinus1To1 = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.feedPointerNormalizedX(normMinus1To1);
    };

    const onMouseDown = (ev: MouseEvent) => {
      if (ev.button !== 0) return;
      this.markGesture();
      const rect = element.getBoundingClientRect();
      if (rect.width > 0) {
        const normMinus1To1 = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        this.feedPointerNormalizedX(normMinus1To1);
      }
      this.launchQueued = true;
    };

    const onTouchStart = (ev: TouchEvent) => {
      if (ev.changedTouches.length === 0) return;
      this.markGesture();
      const touch = ev.changedTouches[0]!;
      this.activeTouchId = touch.identifier;
      this.lastTouchClientX = touch.clientX;
      this.activeDevice = 'TOUCH';
      this.launchQueued = true;
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (this.activeTouchId === null) return;
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0) return;

      for (let i = 0; i < ev.changedTouches.length; i += 1) {
        const t = ev.changedTouches[i]!;
        if (t.identifier === this.activeTouchId) {
          const deltaPx = t.clientX - this.lastTouchClientX;
          this.lastTouchClientX = t.clientX;
          const deltaNorm = deltaPx / rect.width;
          this.feedTouchDeltaNormalized(deltaNorm);
          break;
        }
      }
    };

    const onTouchEnd = (ev: TouchEvent) => {
      for (let i = 0; i < ev.changedTouches.length; i += 1) {
        if (ev.changedTouches[i]!.identifier === this.activeTouchId) {
          this.activeTouchId = null;
          break;
        }
      }
    };

    const clearKeys = () => {
      heldKeys.clear();
      this.leftDown = false;
      this.rightDown = false;
      this.lastKeyPressed = null;
    };

    const onBlur = () => {
      clearKeys();
      this.activeTouchId = null;
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    element.addEventListener('mousemove', onMouseMove);
    element.addEventListener('mousedown', onMouseDown);
    element.addEventListener('touchstart', onTouchStart, { passive: true });
    element.addEventListener('touchmove', onTouchMove, { passive: true });
    element.addEventListener('touchend', onTouchEnd);
    element.addEventListener('touchcancel', onTouchEnd);

    this.cleanupFns = [
      clearKeys,
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onBlur),
      () => element.removeEventListener('mousemove', onMouseMove),
      () => element.removeEventListener('mousedown', onMouseDown),
      () => element.removeEventListener('touchstart', onTouchStart),
      () => element.removeEventListener('touchmove', onTouchMove),
      () => element.removeEventListener('touchend', onTouchEnd),
      () => element.removeEventListener('touchcancel', onTouchEnd),
    ];
  }

  public detach(): void {
    for (const fn of this.cleanupFns) {
      fn();
    }
    this.cleanupFns = [];
  }

  private markGesture(): void {
    if (!this.gestureUnlocked) {
      this.gestureUnlocked = true;
      this.onFirstGesture?.();
    }
  }

  public queueLaunch(): void {
    this.markGesture();
    this.launchQueued = true;
  }

  public clearLaunchQueue(): void {
    this.launchQueued = false;
  }

  public consumeLaunchTrigger(): boolean {
    this.pollGamepads();
    if (this.launchQueued) {
      this.launchQueued = false;
      return true;
    }
    return false;
  }

  public syncPlayerAnchor(currentX: number): void {
    this.touchVirtualTargetX = clamp(currentX, -this.halfWidth, this.halfWidth);
    if (!this.hasPointerTarget) {
      this.pointerTargetX = this.touchVirtualTargetX;
    }
  }

  public feedKey(dir: 'LEFT' | 'RIGHT', isDown: boolean): void {
    if (dir === 'LEFT') {
      this.leftDown = isDown;
      if (isDown) {
        this.lastKeyPressed = 'LEFT';
        this.activeDevice = 'KEYBOARD';
      } else if (this.rightDown) {
        this.lastKeyPressed = 'RIGHT';
      } else {
        this.lastKeyPressed = null;
      }
    } else {
      this.rightDown = isDown;
      if (isDown) {
        this.lastKeyPressed = 'RIGHT';
        this.activeDevice = 'KEYBOARD';
      } else if (this.leftDown) {
        this.lastKeyPressed = 'LEFT';
      } else {
        this.lastKeyPressed = null;
      }
    }
  }

  public feedPointerNormalizedX(normMinus1To1: number): void {
    const clampedNorm = clamp(normMinus1To1, -1, 1);
    const nextTarget = clampedNorm * this.halfWidth;
    if (!this.hasPointerTarget || Math.abs(nextTarget - this.pointerTargetX) > 0.04) {
      this.pointerTargetX = nextTarget;
      this.hasPointerTarget = true;
      this.activeDevice = 'MOUSE';
    }
  }

  public feedTouchDeltaNormalized(deltaFractionOfWidth: number, anchorX?: number): void {
    if (anchorX !== undefined && this.activeDevice !== 'TOUCH') {
      this.touchVirtualTargetX = clamp(anchorX, -this.halfWidth, this.halfWidth);
    }
    const worldSpan = this.halfWidth * 2;
    const worldDelta = deltaFractionOfWidth * worldSpan * 1.35;
    this.touchVirtualTargetX = clamp(
      this.touchVirtualTargetX + worldDelta,
      -this.halfWidth,
      this.halfWidth,
    );
    this.activeDevice = 'TOUCH';
  }

  public pollGamepads(): void {
    const pads = this.gamepadProvider();
    let bestAxis = 0;
    let anyLaunchBtn = false;

    for (let i = 0; i < pads.length; i += 1) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;

      const rawStickX = pad.axes[0] ?? 0;
      let padDir = 0;
      if (Math.abs(rawStickX) >= GAMEPAD_DEADZONE) {
        const sign = Math.sign(rawStickX);
        padDir = sign * ((Math.abs(rawStickX) - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE));
      }

      // Standard arcade fightstick / gamepad D-pad left (14) and right (15)
      const dpadLeft = Boolean(pad.buttons[14]?.pressed);
      const dpadRight = Boolean(pad.buttons[15]?.pressed);
      if (dpadLeft && !dpadRight) padDir = -1;
      else if (dpadRight && !dpadLeft) padDir = 1;

      if (Math.abs(padDir) > Math.abs(bestAxis)) {
        bestAxis = clamp(padDir, -1, 1);
      }

      // Buttons: 0 (A / Cross), 1 (B), 2 (X), 9 (Start)
      if (
        pad.buttons[0]?.pressed ||
        pad.buttons[1]?.pressed ||
        pad.buttons[2]?.pressed ||
        pad.buttons[9]?.pressed
      ) {
        anyLaunchBtn = true;
      }
    }

    if (Math.abs(bestAxis) > 0.01) {
      this.gamepadAxisX = bestAxis;
      this.activeDevice = 'GAMEPAD';
      this.markGesture();
      if (Math.abs(bestAxis) > 0.55 && !this.prevGamepadLaunchPressed) {
        this.launchQueued = true;
      }
    } else {
      this.gamepadAxisX = 0;
    }

    if (anyLaunchBtn && !this.prevGamepadLaunchPressed) {
      this.markGesture();
      this.launchQueued = true;
    }
    this.prevGamepadLaunchPressed = anyLaunchBtn || Math.abs(bestAxis) > 0.55;
  }

  /**
   * Advances player horizontal coordinate for one fixed timestep, returning updated x and normalized velocity [-1..1].
   */
  public stepPlayerX(currentX: number, dt: number): { x: number; velXNorm: number } {
    this.pollGamepads();

    // If keyboard keys are actively held, keyboard takes crisp arcade priority when pressed
    if ((this.leftDown || this.rightDown) && this.activeDevice === 'KEYBOARD') {
      const dir =
        this.leftDown && this.rightDown
          ? this.lastKeyPressed === 'LEFT'
            ? -1
            : 1
          : this.leftDown
            ? -1
            : 1;
      const nextX = clamp(currentX + dir * KEYBOARD_STRAFE_SPEED * dt, -this.halfWidth, this.halfWidth);
      this.touchVirtualTargetX = nextX;
      const actualVel = dt > 0 ? (nextX - currentX) / dt : 0;
      return { x: nextX, velXNorm: clamp(actualVel / KEYBOARD_STRAFE_SPEED, -1, 1) };
    }

    if (this.activeDevice === 'GAMEPAD') {
      if (Math.abs(this.gamepadAxisX) < 0.01) {
        return { x: clamp(currentX, -this.halfWidth, this.halfWidth), velXNorm: 0 };
      }
      const nextX = clamp(
        currentX + this.gamepadAxisX * GAMEPAD_STRAFE_SPEED * dt,
        -this.halfWidth,
        this.halfWidth,
      );
      this.touchVirtualTargetX = nextX;
      const actualVel = dt > 0 ? (nextX - currentX) / dt : 0;
      return { x: nextX, velXNorm: clamp(actualVel / GAMEPAD_STRAFE_SPEED, -1, 1) };
    }

    if (this.activeDevice === 'MOUSE' && this.hasPointerTarget) {
      const diff = this.pointerTargetX - currentX;
      const maxStep = MAX_POINTER_CHASE_SPEED * dt;
      const delta = clamp(diff, -maxStep, maxStep);
      const nextX = clamp(currentX + delta, -this.halfWidth, this.halfWidth);
      this.touchVirtualTargetX = nextX;
      const actualVel = dt > 0 ? (nextX - currentX) / dt : 0;
      return { x: nextX, velXNorm: clamp(actualVel / MAX_POINTER_CHASE_SPEED, -1, 1) };
    }

    if (this.activeDevice === 'TOUCH') {
      const diff = this.touchVirtualTargetX - currentX;
      const maxStep = MAX_POINTER_CHASE_SPEED * dt;
      const delta = clamp(diff, -maxStep, maxStep);
      const nextX = clamp(currentX + delta, -this.halfWidth, this.halfWidth);
      const actualVel = dt > 0 ? (nextX - currentX) / dt : 0;
      return { x: nextX, velXNorm: clamp(actualVel / MAX_POINTER_CHASE_SPEED, -1, 1) };
    }

    return { x: clamp(currentX, -this.halfWidth, this.halfWidth), velXNorm: 0 };
  }
}
