import type { Kit } from '../models/kit';
import { boxesAlong, SHADE } from './blocks';
import type { DoorSize } from './fixtureForms';

/** How wide a door's posts are: the same as in fixtureForms.ts. */
const POST = 0.2;

/** Half the gap the bars leave between them, where the lamp is. */
export const GAP = 0.1;

/** How high a bar stands, how far it starts below the wall's top, and how far its cap and strip rise above it. */
const HIGH = 0.3;
const BELOW = 0.1;
const CAP = 0.08;

/** The height of the top of a bar's cap over a wall `height` high. */
export const barTop = (height: number): number => height - BELOW + HIGH + CAP;

/** The clear opening between a door's posts, in the blocks' units. */
export const openingOf = ({ length }: DoorSize): number => length - POST * 2;

/**
 * One of a shut door's two bars, drawn where it lies when shut: a smooth dark
 * bar, wider than the wall so that its edge shows over the floor, with a bright
 * strip along its top and a tall steel cap at the end by the middle. `side` is
 * -1 for the bar from the negative end of the doorway and 1 for the other. The
 * walls are ribbed across and the bars are not, so that from above a shut door
 * is a line across its opening, a latch with a gap and a lamp in the middle,
 * whichever wall it is in.
 */
export function addDoorBar(kit: Kit, { length, height: h, thick, long }: DoorSize, side: -1 | 1) {
  const box = boxesAlong(long);
  const half = length / 2 - POST;
  const deep = thick * 1.3;
  const base = h - BELOW;
  const [from, to] = side < 0 ? [-half, -GAP] : [GAP, half];
  const [inner, outer] = side < 0 ? [to, from] : [from, to];
  kit.hull('dark', box(from, to, deep, base, HIGH), 0.04, { a: 0, v: SHADE.foot });
  // The cap by the middle: taller than the bar, and bright.
  const capFrom = side < 0 ? inner - 0.12 : inner;
  kit.hull('steel', box(capFrom, capFrom + 0.12, deep * 1.06, base, HIGH + CAP), 0.02, {
    a: 0,
    v: 0.8,
  });
  // A line along the bar, which no wall has.
  const [a, b] = [Math.min(outer, inner) + 0.14, Math.max(outer, inner) - 0.14];
  kit.hull('steel', box(a, b, 0.07, base + HIGH, CAP * 0.6), 0.01, { a: 0, v: 0.7 });
  // The stub that slides into the post.
  const [stubFrom, stubTo] = side < 0 ? [-half - POST * 0.9, -half] : [half, half + POST * 0.9];
  kit.hull('dark', box(stubFrom, stubTo, deep * 0.8, base + 0.03, HIGH * 0.8), 0.02, {
    a: 0,
    v: SHADE.foot,
  });
}
