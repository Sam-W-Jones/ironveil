import { Kit } from '../models/kit';
import type { Point } from '../models/hull';
import { B, P, oct } from '../models/shapes';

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

/** A block's lid: its thickness, and how far the body under it is set in. */
const LID = 0.2;
const INSET = 0.07;

/**
 * Cover: a machine housing. Its lid is exactly as wide and deep as the
 * block, because the lid is what the simulation's rectangle is drawn as, and
 * everything under it is set in. The origin is the middle of its foot.
 */
export function addCover(kit: Kit, size: BlockSize): void {
  const { width: w, height: h, depth: d } = size;
  const across = w - 2 * INSET;
  const deep = d - 2 * INSET;
  kit.hull('dark', B(across + 0.06, 0.14, deep + 0.06, { y: 0 }), 0.03, { a: 0, v: SHADE.foot });
  kit.hull('base', B(across, h - LID - 0.08, deep, { y: 0.1 }), 0.04, { a: 0.2, v: SHADE.body });
  kit.hull('light', B(w, LID, d, { y: h - LID }), 0.05, { a: 0.1, v: SHADE.top });
  // Posts at the front corners carry the lid.
  kit.both(() =>
    kit.hull('base', B(0.16, h - LID, 0.14, { x: across / 2 - 0.04, y: 0, z: deep / 2 }), 0.03, {
      a: 0,
      v: SHADE.post,
    }),
  );
  const vents = Math.max(1, Math.round(w / 1.1));
  for (let i = 0; i < vents; i++) {
    const x = ((i + 0.5) / vents - 0.5) * (across - 0.4);
    kit.at([x, (h - LID) * 0.52, deep / 2 + 0.01], 0, () => kit.vent(0.52, 0.26, 4));
  }
  addHatch(kit, size);
}

/** What stands on the lid: a round hatch on a square block, or a rib along a long one. */
function addHatch(kit: Kit, { width: w, height: h, depth: d }: BlockSize): void {
  const least = Math.min(w, d);
  if (Math.max(w, d) / least < 1.35) {
    kit.cyl('dark', [0, h - 0.02, 0], [0, h + 0.03, 0], least * 0.3, least * 0.3, 24, {
      v: SHADE.trim,
    });
    kit.at([0, h + 0.03, 0], [-Math.PI / 2, 0, 0], () =>
      kit.hull('base', P(oct(least * 0.2, least * 0.2, least * 0.08), 0, 0.03), 0.015, {
        a: 0,
        v: SHADE.top,
      }),
    );
    return;
  }
  const long = w > d;
  const reach = (long ? w : d) * 0.32;
  for (const side of [-1, 1]) {
    const [x, z] = long ? [side * reach, 0] : [0, side * reach];
    const [rw, rd] = long ? [0.1, d * 0.7] : [w * 0.7, 0.1];
    kit.hull('dark', B(rw, 0.05, rd, { x, y: h - 0.01, z }), 0.012, { a: 0, v: SHADE.trim });
  }
}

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
