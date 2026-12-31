import type { Tuning } from '../config/tuning';
import type { Side } from '../models/motion';

/**
 * What a mech does while nothing happens: its weight goes from one side to
 * the other, it looks about, and it lets its guns down and shifts them. All
 * of it follows from the clock alone, so it is the same at any frame rate.
 * Angles are in radians.
 */
export interface Idle {
  /** How far it has come to rest, from 0 to 1. */
  rest: number;
  /** Its weight over to its own left, and the turn of its chest and head. */
  side: number;
  turn: number;
  look: number;
  nod: number;
  /** How far each gun's muzzle is let down. */
  readonly lower: Record<Side, number>;
}

export const createIdle = (): Idle => ({
  rest: 0,
  side: 0,
  turn: 0,
  look: 0,
  nod: 0,
  lower: { left: 0, right: 0 },
});

const RADIANS = Math.PI / 180;
/** How long a glance itself takes, in seconds. */
const TURNS_IN = 0.28;

const smooth = (t: number): number => {
  const held = Math.max(0, Math.min(1, t));
  return held * held * (3 - 2 * held);
};

/** Something between -1 and 1 for the `n`th of a row, with no pattern an eye would find. Seldom near 0, so that it is seen to be something. */
const chance = (n: number): number => {
  const far = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  const share = (far - Math.floor(far)) * 2 - 1;
  return Math.sign(share) * Math.sqrt(Math.abs(share));
};

/** One of those after the other, `time` into them, each held for `lasts` and come to quickly. */
function held(time: number, lasts: number, row: number): number {
  const at = time / lasts;
  const n = Math.floor(at);
  const was = chance(n - 1 + row);
  return was + (chance(n + row) - was) * smooth(((at - n) * lasts) / TURNS_IN);
}

/** Writes how it stands at `time`, having had nothing to do for `still` seconds. */
export function idleOf(idle: Idle, time: number, still: number, look: Tuning['idle']): Idle {
  const after = Math.max(0.05, look.afterMs / 1000);
  const rest = (idle.rest = smooth(still / after - 0.35));
  const lasts = Math.max(0.2, look.glanceMs / 1000);
  const shift = Math.sin((time * Math.PI * 2000) / Math.max(look.shiftMs, 100));
  idle.side = shift * look.shiftDeg * RADIANS * rest;
  // Its weight and its shoulders never go the same way at once.
  idle.turn = -shift * look.shiftDeg * 1.4 * RADIANS * rest;
  idle.look = held(time, lasts, 0) * look.glanceDeg * RADIANS * rest;
  idle.nod = (0.05 + held(time, lasts * 1.7, 300) * 0.1) * rest;
  const lower = look.lowerDeg * RADIANS * rest;
  idle.lower.left = lower * (1 + held(time, lasts * 2.3, 700) * 0.35);
  idle.lower.right = lower * (1 + held(time, lasts * 2.7, 900) * 0.35);
  return idle;
}
