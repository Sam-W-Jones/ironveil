import type { Point } from '../../hull';
import type { Kit } from '../../kit';
import type { PlateOptions } from '../../plates';
import type { Role } from '../../roles';

/** Point sets for shapes laid round the vertical, which the machines share. Angles run from ahead toward the left. */

export const TAU = Math.PI * 2;

/** A point `r` from the vertical through the origin, `y` up, at `angle`. */
export const polar = (r: number, angle: number, y: number): Point => [
  Math.sin(angle) * r,
  y,
  Math.cos(angle) * r,
];

/** `n` corners round a level circle, the first at `turn`. */
export const circle = (n: number, r: number, y: number, turn = 0): Point[] =>
  Array.from({ length: n }, (_, i) => polar(r, turn + (i / n) * TAU, y));

/** Where a piece of a ring lies. */
export interface ArcSpan {
  /** Its inner and outer edges. */
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  /** The angle of its middle, and how far it reaches each way from there. */
  readonly at: number;
  readonly half: number;
  /** How far its top is drawn in from both edges, and its ends with it: 0 for a plain block. */
  readonly bevel?: number;
}

/** One block of a ring. Its outer edge has a corner in the middle, so that a few of them look round. */
export function arc(
  k: Kit,
  role: Role,
  { from, to, low, high, at, half, bevel = 0 }: ArcSpan,
  chamfer?: number,
  options?: PlateOptions,
): void {
  const inward = bevel / to;
  k.hull(
    role,
    [
      polar(from, at - half, low),
      polar(from, at + half, low),
      polar(to, at - half, low),
      polar(to, at, low),
      polar(to, at + half, low),
      polar(from + bevel, at - half + inward, high),
      polar(from + bevel, at + half - inward, high),
      polar(to - bevel, at - half + inward, high),
      polar(to - bevel, at, high),
      polar(to - bevel, at + half - inward, high),
    ],
    chamfer,
    options,
  );
}
