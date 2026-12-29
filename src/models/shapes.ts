import type { Point } from './hull';

/**
 * Point sets for the hulls in src/models/forms. Their names are one letter
 * long because the forms use them on nearly every line.
 */

/** A corner of an outline drawn flat, in x and y. */
export type Flat = readonly [x: number, y: number];

/** How a box is placed, tapered and leaned. */
export interface BoxOptions {
  /** The middle of the bottom along x: 0 unless given. */
  readonly x?: number;
  /** The height of the bottom: half the box below 0 unless given. */
  readonly y?: number;
  /** The middle of the bottom along z: 0 unless given. */
  readonly z?: number;
  /** The top's width as a share of the bottom's: 1 unless given. */
  readonly tw?: number;
  /** The top's depth as a share of the bottom's: 1 unless given. */
  readonly td?: number;
  /** How far the top is shifted along x. */
  readonly sx?: number;
  /** How far the top is shifted along z. */
  readonly sz?: number;
}

/** B for box: `w` wide, `h` high and `d` deep, tapered toward the top if asked. */
export function B(w: number, h: number, d: number, o: BoxOptions = {}): Point[] {
  const { x = 0, y = -h / 2, z = 0, tw = 1, td = 1, sx = 0, sz = 0 } = o;
  const a = (tw * w) / 2;
  const b = (td * d) / 2;
  return [
    [x - w / 2, y, z - d / 2],
    [x + w / 2, y, z - d / 2],
    [x + w / 2, y, z + d / 2],
    [x - w / 2, y, z + d / 2],
    [x - a + sx, y + h, z - b + sz],
    [x + a + sx, y + h, z - b + sz],
    [x + a + sx, y + h, z + b + sz],
    [x - a + sx, y + h, z + b + sz],
  ];
}

/** S for symmetric: the points, and the same points mirrored to the other side of x = 0. */
export const S = (points: readonly Point[]): Point[] => [
  ...points,
  ...points.map(([x, y, z]): Point => [-x, y, z]),
];

/**
 * P for prism: an outline drawn at `z0` and again at `z1`, where it is `s`
 * times as large about its middle, so a plate's front is smaller than its back.
 */
export function P(outline: readonly Flat[], z0: number, z1: number, s = 0.86): Point[] {
  let cx = 0;
  let cy = 0;
  for (const [x, y] of outline) {
    cx += x / outline.length;
    cy += y / outline.length;
  }
  return [
    ...outline.map(([x, y]): Point => [x, y, z0]),
    ...outline.map(([x, y]): Point => [cx + (x - cx) * s, cy + (y - cy) * s, z1]),
  ];
}

/** An outline for `P`: a rectangle reaching `w` and `h` each way, with corners cut by `c`. */
export const oct = (w: number, h: number, c: number): Flat[] => [
  [-w + c, -h],
  [w - c, -h],
  [w, -h + c],
  [w, h - c],
  [w - c, h],
  [-w + c, h],
  [-w, h - c],
  [-w, -h + c],
];
