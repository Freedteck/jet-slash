import * as THREE from 'three';

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.1;

export const CORRIDOR_HALF_WIDTH = 13.5;
export const PLAYER_Z = 7.5;
export const SPAWN_Z = -44.0;
export const DESPAWN_Z = 14.5;

export const LAUNCH_SWOOP_DURATION = 0.85;

// Pre-allocated module-level scratch primitives to eliminate per-frame heap allocations
export const _v3A = new THREE.Vector3();
export const _v3B = new THREE.Vector3();
export const _v3C = new THREE.Vector3();
export const _v3D = new THREE.Vector3();
export const _quatA = new THREE.Quaternion();
export const _eulerA = new THREE.Euler();
export const _mat4A = new THREE.Matrix4();
export const _colorA = new THREE.Color();
export const _colorB = new THREE.Color();

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function evalCubicBezier3D(
  out: THREE.Vector3,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  t: number,
): THREE.Vector3 {
  const u = clamp(t, 0, 1);
  const inv = 1 - u;
  const b0 = inv * inv * inv;
  const b1 = 3 * inv * inv * u;
  const b2 = 3 * inv * u * u;
  const b3 = u * u * u;

  out.set(
    b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
    b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
    b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z,
  );
  return out;
}

/**
 * Deterministic fixed-timestep accumulator with frame-spike clamping and programmable hit-stop.
 */
export class FixedStepAccumulator {
  public accumulatorSec = 0;
  public hitStopRemainingSec = 0;

  public reset(): void {
    this.accumulatorSec = 0;
    this.hitStopRemainingSec = 0;
  }

  public triggerHitStop(durationSec: number): void {
    if (durationSec > this.hitStopRemainingSec) {
      this.hitStopRemainingSec = durationSec;
    }
  }

  /**
   * Advances timers by clamped rawDtSec and returns how many FIXED_DT simulation steps to run,
   * plus the clamped visual dt for camera shake / non-frozen effects.
   */
  public consume(rawDtSec: number): { steps: number; clampedDt: number; alpha: number } {
    if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
      return { steps: 0, clampedDt: 0, alpha: this.accumulatorSec / FIXED_DT };
    }

    const clampedDt = Math.min(rawDtSec, MAX_FRAME_DT);

    if (this.hitStopRemainingSec > 0) {
      const absorbed = Math.min(this.hitStopRemainingSec, clampedDt);
      this.hitStopRemainingSec -= absorbed;
      const leftover = clampedDt - absorbed;
      if (leftover <= 0) {
        return { steps: 0, clampedDt, alpha: this.accumulatorSec / FIXED_DT };
      }
      this.accumulatorSec += leftover;
    } else {
      this.accumulatorSec += clampedDt;
    }

    let steps = 0;
    while (this.accumulatorSec >= FIXED_DT && steps < 8) {
      this.accumulatorSec -= FIXED_DT;
      steps += 1;
    }

    return {
      steps,
      clampedDt,
      alpha: clamp(this.accumulatorSec / FIXED_DT, 0, 1),
    };
  }
}
