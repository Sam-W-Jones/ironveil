import type { Point } from '../models/hull';
import { B } from '../models/shapes';

/** Room pixels for one unit of a block's kit: far more than a mech's, so its panels are large enough to see. */
export const BLOCK_SCALE = 40;

/** A block's size, in its kit's units. */
export interface BlockSize {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

/**
 * How bright each piece of a block is, as a multiple of a mech's plates. The
 * lids lie flat under the key light, so they need less than the fronts.
 */
export const SHADE = { foot: 0.25, body: 0.5, post: 0.5, top: 0.2, trim: 0.17 } as const;

/** Makes boxes on a wall that runs along x, or along z: from one point to another along it, `wide` across. */
export type WallBox = (from: number, to: number, wide: number, y: number, high: number) => Point[];
export function boxesAlong(long: boolean): WallBox {
  return (from, to, wide, y, high) => {
    const middle = (from + to) / 2;
    const span = to - from;
    return long ? B(span, high, wide, { x: middle, y }) : B(wide, high, span, { y, z: middle });
  };
}
