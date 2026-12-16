/** Small motion helpers: every tween has a fixed duration, so every motion ends on its own. */

export const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;

export interface Tween {
  /** Advances the tween; returns false once it has finished. */
  step(now: number): boolean;
}

/** Calls `apply` with eased progress from 0 to 1 over `duration` ms. */
export function tween(
  start: number,
  duration: number,
  apply: (progress: number) => void,
  ease: (t: number) => number = easeInOut,
): Tween {
  return {
    step(now) {
      const t = Math.min(Math.max((now - start) / duration, 0), 1);
      apply(ease(t));
      return t < 1;
    },
  };
}

/** Moves `value` towards `target` with a half-life in ms; snaps once close enough. */
export function damp(
  value: number,
  target: number,
  halfLife: number,
  dt: number,
  epsilon = 1e-4,
): number {
  const next = target + (value - target) * 2 ** (-dt / halfLife);
  return Math.abs(next - target) < epsilon ? target : next;
}

/**
 * Time since the last frame, in ms. Not capped: damping is exact for any step, so a slow frame
 * moves things further instead of stretching every motion over more frames.
 */
export function frameStep(now: number, last: number): number {
  return last ? now - last : 16;
}

/** The longest any single motion of the scene may take, in ms. Tested. */
export const longestMotion = 2600;
