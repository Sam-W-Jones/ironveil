import type { Kit } from '../models/kit';
import type { Point } from '../models/hull';
import { boxesAlong, SHADE } from './blocks';
import type { DoorSize } from './fixtureForms';

/** How wide a door's posts are: the same as in fixtureForms.ts. */
const POST = 0.2;

/** Half the gap the bars leave between them, where the lamp is. */
export const GAP = 0.1;

/** How high a bar stands, how far it starts below the wall's top, and how far its cap rises above it. */
const HIGH = 0.3;
const BELOW = 0.1;
const CAP = 0.08;

/** How bright a bar's body is: a plain grey plate, as a black one would look like a hole in the wall. */
const BODY = 0.3;

/** The line of light along a bar: how wide, and how far it stands out. It stops at the cap, which is this long. */
const LINE = 0.11;
const PROUD = 0.03;
const CAP_LONG = 0.12;

/** How far down the door's face its own rail runs, as a share of its height, and how high that is. */
const RAIL_AT = 0.34;
const RAIL_HIGH = 0.24;

/** The height of the top of a bar's cap over a wall `height` high. */
export const barTop = (height: number): number => height - BELOW + HIGH + CAP;

/** The clear opening between a door's posts, in the blocks' units. */
export const openingOf = ({ length }: DoorSize): number => length - POST * 2;

/** How deep a bar is: more than the wall, so that its edge shows over the floor. */
const deepOf = ({ thick }: DoorSize): number => thick * 1.3;

/** Where a bar lies along the doorway: from the middle, and to its post. */
const spanOf = ({ length }: DoorSize, side: -1 | 1): { inner: number; outer: number } => ({
  inner: side * GAP,
  outer: side * (length / 2 - POST),
});

/**
 * One of a shut door's two bars, drawn where it lies when shut: a smooth grey
 * bar with a tall steel cap at the end by the middle. `side` is -1 for the bar
 * from the negative end of the doorway and 1 for the other. The walls are
 * ribbed across and the bars are not, so that from above a shut door is a
 * latch across its opening, whichever wall it is in. The front of a door in
 * the north wall is seen too, and there each bar has a rail across the face.
 */
export function addDoorBar(kit: Kit, size: DoorSize, side: -1 | 1): void {
  const { height: h, long } = size;
  const box = boxesAlong(long);
  const deep = deepOf(size);
  const base = h - BELOW;
  const { inner, outer } = spanOf(size, side);
  const [from, to] = side < 0 ? [outer, inner] : [inner, outer];
  kit.hull('base', box(from, to, deep, base, HIGH), 0.04, { a: 0, v: BODY });
  // The cap by the middle: taller than the bar, and bright.
  const capFrom = side < 0 ? inner - CAP_LONG : inner;
  const [capTo, capHigh] = [capFrom + CAP_LONG, HIGH + CAP];
  kit.hull('steel', box(capFrom, capTo, deep * 1.06, base, capHigh), 0.02, { a: 0, v: 0.8 });
  // The stub in the post: long enough that no gap opens there as the bars bounce.
  const [stubFrom, stubTo] = side < 0 ? [outer - POST * 0.9, outer] : [outer, outer + POST * 0.9];
  kit.hull('dark', box(stubFrom, stubTo, deep * 0.8, base + 0.03, HIGH * 0.8), 0.02, {
    a: 0,
    v: SHADE.foot,
  });
  if (!long) return;
  kit.at([0, 0, deep / 2 - 0.06], 0, () =>
    kit.hull('steel', box(from, to, 0.14, h * RAIL_AT, RAIL_HIGH), 0.02, { a: 0, v: 0.45 }),
  );
}

/** A box as three draws it: its size, and its middle. */
export interface LineBox {
  readonly size: Point;
  readonly at: Point;
}

/**
 * The lines of light on a bar: one along its top, from the cap to the post,
 * and where a door shows its front, one along the rail there. Lit, they and
 * the lamp are one straight line across the opening, which no wall has and no
 * open door does.
 */
export function barLines(size: DoorSize, side: -1 | 1): LineBox[] {
  const { height: h, long } = size;
  const { inner, outer } = spanOf(size, side);
  const start = inner + side * CAP_LONG;
  const [span, middle] = [Math.abs(outer - start), (outer + start) / 2];
  const line = (y: number, off: number, wide: number, high: number): LineBox => ({
    size: long ? [span, high, wide] : [wide, high, span],
    at: long ? [middle, y, off] : [off, y, middle],
  });
  const top = line(h - BELOW + HIGH, 0, LINE, PROUD * 2);
  if (!long) return [top];
  const front = deepOf(size) / 2 + 0.01;
  return [top, line(h * RAIL_AT + RAIL_HIGH / 2, front, PROUD * 2, LINE * 0.8)];
}
