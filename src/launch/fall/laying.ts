import type { Rng } from '../../sim/rng';
import { laid, rails, RAILS, turned, water } from './streets';

/** A plain block: where the middle of its foot is, how long, high and wide it is, and how far it is turned. */
export interface Block {
  readonly x: number;
  readonly z: number;
  readonly long: number;
  readonly high: number;
  readonly wide: number;
  readonly turn: number;
  /** Anything from 0 to 1, for how it differs from the next. */
  readonly own: number;
  readonly round?: boolean;
  /** How high off the ground its foot is, for what hangs up there. */
  readonly y?: number;
}

/** A lamp: where it is, how bright, how far its light goes on the ground (0 for none), and its colour. */
export interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly bright: number;
  readonly pool: number;
  /** From 0, deep yellow, by 1, pale, to 2, cold white; and under 0 it is red. */
  readonly hue: number;
  /** How fast it goes, in units a second, for what drives. */
  readonly goX?: number;
  readonly goZ?: number;
}

export interface Smoke {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** All of it, as it is put down. */
export interface Laying {
  blocks: Block[];
  lamps: Lamp[];
  stacks: Smoke[];
}

export const between = (rng: Rng, from: number, to: number): number =>
  from + (to - from) * rng.next();

/** Puts a lamp at a place along the streets. */
export function lampOn(land: Laying, a: number, b: number, lamp: Omit<Lamp, 'x' | 'z'>): void {
  const [x, z] = laid(a, b);
  land.lamps.push({ ...lamp, x, z });
}

/** Puts a block at a place along the streets, unless that is in the water or on the rails. */
export function blockOn(
  land: Laying,
  rng: Rng,
  a: number,
  b: number,
  [long, high, wide]: readonly [number, number, number],
  rest: { round?: boolean; y?: number } = {},
): boolean {
  const [x, z] = laid(a, b);
  const own = rng.next();
  const half = Math.hypot(long, wide) / 2;
  if (water(x, z) < 1.1 + half / 52 || rails(x, z) < RAILS.half + half) return false;
  land.blocks.push({ x, z, long, high, wide, turn: turned(a, b), own, ...rest });
  return true;
}
