import type { Kit } from '../models/kit';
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

/** How long a wall runs before it shows a post. */
const BAY = 4;

/** Makes boxes on a wall that runs along x, or along z: from one point to another along it, `wide` across. */
export type WallBox = (from: number, to: number, wide: number, y: number, high: number) => Point[];
export function boxesAlong(long: boolean): WallBox {
  return (from, to, wide, y, high) => {
    const middle = (from + to) / 2;
    const span = to - from;
    return long ? B(span, high, wide, { x: middle, y }) : B(wide, high, span, { y, z: middle });
  };
}

/**
 * A wall: plain slabs between posts, all as deep as the wall and rising to
 * the same height, with a kick plate along the front. The origin is the
 * middle of its foot.
 */
export function addWall(kit: Kit, { width: w, height: h, depth: d }: BlockSize): void {
  const long = w >= d;
  const length = long ? w : d;
  const thick = long ? d : w;
  const bays = Math.max(1, Math.round(length / BAY));
  const step = length / bays;
  const box = boxesAlong(long);
  for (let i = 0; i < bays; i++) {
    const from = -length / 2 + i * step;
    kit.hull('base', box(from + 0.16, from + step - 0.16, thick, 0, h), 0.04, {
      a: 0.25,
      v: SHADE.top,
    });
    kit.hull('dark', box(from + 0.16, from + step - 0.16, thick + 0.06, 0, 0.14), 0.02, {
      a: 0,
      v: SHADE.foot,
    });
  }
  for (let i = 0; i <= bays; i++) {
    const at = -length / 2 + i * step;
    const from = Math.max(-length / 2, at - 0.2);
    const to = Math.min(length / 2, at + 0.2);
    kit.hull('light', box(from, to, thick + 0.08, 0, h + 0.03), 0.04, { a: 0, v: SHADE.trim });
  }
}
