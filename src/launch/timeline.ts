import type { Tuning } from '../config/tuning';

/** What the bay is doing at one moment of the beats. Each share runs from 0 to 1. */
export interface Beats {
  /** How far each shoulder clamp has let go: the mech's own left, then right. */
  readonly left: number;
  readonly right: number;
  /** How far the hatch is open. */
  readonly hatch: number;
  /** How far the hoist's hook has opened. */
  readonly hook: number;
  /** How far the mech has dropped, in model units: a small sag first, then the fall. */
  readonly drop: number;
  /** How far the mech swings on its chain, in radians, after the second clamp has gone. */
  readonly swing: number;
  /** How hard the picture shakes, in model units, arriving after the clamp that caused it. */
  readonly shake: number;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Starts slowly and ends slowly: a heavy thing getting going. */
const smooth = (x: number): number => x * x * (3 - 2 * x);

/** The most the timeline looks at: the share of `ms` gone since `at`, over `over`. */
const since = (ms: number, at: number, over: number): number => clamp01((ms - at) / over);

/** What follows a shock: a quick rise and a slow fade, at `ms` after it. */
const afterShock = (ms: number, at: number, over: number): number => {
  const t = ms - at;
  return t <= 0 ? 0 : Math.exp((-3 * t) / over) * Math.min(1, t / 60);
};

/**
 * The bay at `ms` into the beats, which begin when the last line has been
 * read. Before then, `ms` is negative and nothing has begun. `open` is a hatch
 * that stood open from the start.
 */
export function beatsAt(ms: number, time: Tuning['launch'], open: boolean): Beats {
  const { clampLeftMs, clampRightMs, clampOpenMs, hatchAtMs, hatchOpenMs } = time;
  const { releaseAtMs, hookMs, sagMs, sag, fall, shake, shakeMs, shakeLateMs, swing, swingMs } =
    time;
  const falling = Math.max(0, (ms - releaseAtMs - sagMs) / 1000);
  const eased = smooth(since(ms, releaseAtMs, sagMs));
  const kicks = [
    afterShock(ms, clampLeftMs + shakeLateMs, shakeMs),
    afterShock(ms, clampRightMs + shakeLateMs, shakeMs),
  ];
  const turn = (ms - clampRightMs) / 1000;
  return {
    left: smooth(since(ms, clampLeftMs, clampOpenMs)),
    right: smooth(since(ms, clampRightMs, clampOpenMs)),
    hatch: open ? 1 : smooth(since(ms, hatchAtMs, hatchOpenMs)),
    hook: smooth(since(ms, releaseAtMs, hookMs)),
    drop: sag * eased + 0.5 * fall * falling * falling,
    // A heavy mech takes up the swing late, and loses it slowly.
    swing:
      ms < clampRightMs
        ? 0
        : swing * Math.exp((-3 * (ms - clampRightMs)) / swingMs) * Math.sin(turn * 2.1),
    shake: shake * Math.max(...kicks),
  };
}
