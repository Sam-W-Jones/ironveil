import type { Point } from '../../hull';
import type { Kit } from '../../kit';
import type { Role } from '../../roles';
import { B, S } from '../../shapes';

/** How far forward the ram's face stands at `x`: it falls back a little toward its ends. */
const faceAt = (x: number): number => 6.7 - 0.042 * x * x;

/**
 * The ram's outline seen from its end: how high, how far forward, and how
 * thick it is there. It leans back, so that its paint shows from above
 * whichever way it faces.
 */
const FOOT = [-3.15, 1.25, 0.5] as const;
const KNEE = [-1.6, 0.6, 0.6] as const;
const BROW = [1.3, -0.25, 0.7] as const;
const TOP = [2.0, -1.0, 0.9] as const;

/** How far forward the ram's paint is at a height between its knee and its brow. */
const leanAt = (y: number): number =>
  KNEE[1] + ((y - KNEE[0]) / (BROW[0] - KNEE[0])) * (BROW[1] - KNEE[1]);
/** A point on that paint, or `out` before it. */
const onFace = (x: number, y: number, out: number): Point => [x, y, faceAt(x) + leanAt(y) + out];

type Step = readonly [y: number, forward: number, thick: number];

/** One slab of the ram between two uprights, from one step of its outline to another. */
function slab(k: Kit, role: Role, x0: number, x1: number, low: Step, high: Step): void {
  const wall = ([y, forward, thick]: Step): Point[] =>
    [x0, x1].flatMap((x): Point[] => [
      [x, y, faceAt(x) + forward],
      [x, y, faceAt(x) + forward - thick],
    ]);
  k.hull(role, [...wall(low), ...wall(high)], 0.07, { b: false });
}

/** One dark stripe of the band across the ram's brow, leaning toward the middle. */
function stripe(k: Kit, x: number): void {
  const [low, high, wide, over] = [0.02, 1.22, 0.52, 0.62];
  k.hull(
    'accent',
    [0.05, -0.2].flatMap((out) => [
      onFace(x, high, out), onFace(x + wide, high, out), onFace(x + over, low, out), onFace(x + over + wide, low, out),
    ]),
    0.02,
    { a: 0 },
  );
}

/** A scrape down to bare metal, from one point of the face to another. */
function scrape(k: Kit, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], wide: number): void {
  const end = (x: number, y: number, w: number): Point[] => [onFace(x, y - w, 0.085), onFace(x, y + w, 0.085), onFace(x, y, -0.1)];
  k.hull('steel', [...end(x0, y0, wide * 0.3), ...end((x0 + x1) / 2, (y0 + y1) / 2, wide), ...end(x1, y1, wide * 0.4)], 0.01, { a: 0, v: 1.6 });
}

/**
 * The ram: seven slabs bolted side by side to a beam, on two arms and four
 * hydraulic cylinders. It has met a great deal: one corner is gone, one slab
 * is newer than the rest, and its lip is bare.
 */
export function droverRam(k: Kit): void {
  const edges = [0.62, 2.1, 3.65, 5.25] as const;
  slab(k, 'plate', -0.56, 0.56, FOOT, KNEE);
  slab(k, 'plate', -0.56, 0.56, KNEE, BROW);
  slab(k, 'plate', -0.56, 0.56, BROW, TOP);
  k.both((side) => {
    for (let i = 0; i < 3; i++) {
      const [x0, x1] = [edges[i] + 0.02, edges[i + 1] - 0.03];
      const newer = side < 0 && i === 1;
      slab(k, 'plate', x0, x1, FOOT, KNEE);
      slab(k, newer ? 'light' : 'plate', x0, x1, KNEE, BROW);
      // The top of the last slab on the right was torn away.
      if (side > 0 || i < 2) slab(k, 'plate', x0, x1, BROW, TOP);
    }
    for (const x of [0.02, 1.12, 2.24, 3.42, 4.56]) {
      if (side < 0 && (x === 2.24 || x === 1.12)) continue;
      stripe(k, x - (x > 4.5 ? 0.45 : 0));
    }
    // A rib stands between each two slabs, worn bright.
    for (const x of edges.slice(0, 3)) {
      const rib = ([y, forward]: Step, out: number): Point[] => [
        [x - 0.09, y, faceAt(x) + forward + out], [x + 0.09, y, faceAt(x) + forward + out],
      ];
      k.hull('steel', [...rib(FOOT, 0.1), ...rib(KNEE, 0.14), ...rib(KNEE, -0.2), ...rib(FOOT, -0.2)], 0.03, { a: 0 });
      k.hull('steel', [...rib(KNEE, 0.14), ...rib(BROW, 0.13), ...rib(KNEE, -0.2), ...rib(BROW, -0.2)], 0.03, { a: 0 });
    }
    // Teeth along the lip.
    for (const x of [0.3, 1.3, 2.35, 3.35, 4.4]) {
      const z = faceAt(x) + FOOT[1] - 0.05;
      k.hull('steel', [...B(0.62, 0.55, 0.3, { x, y: -3.2, z }), [x - 0.2, -3.28, z + 0.6], [x + 0.2, -3.28, z + 0.6]], 0.05, { a: 0, v: 1.2 });
    }
    // Its ends turn back to cover the front wheels.
    k.hull('base', [
      [5.24, -2.9, 6.4], [5.24, 1.2, 5.2], [5.02, -2.9, 6.3], [5.02, 1.2, 5.1], [5.05, -2.3, 4.7], [5.05, 0.7, 4.5],
      [4.86, -2.3, 4.7], [4.86, 0.7, 4.5],
    ], 0.05, { b: false });
    // What carries it: an arm, and two cylinders over each other.
    k.hull('dark', [
      [1.5, -2.6, 6.6], [2.6, -2.6, 6.4], [1.5, -0.9, 6.3], [2.6, -0.9, 6.1], [1.3, -2.1, 3.6], [1.9, -2.1, 3.6],
      [1.3, -1.1, 3.6], [1.9, -1.1, 3.6],
    ], 0.08, { a: 0 });
    k.piston([3.0, -0.35, 4.3], [3.3, 0.75, 5.4], 0.22);
    k.piston([0.55, -0.3, 4.4], [0.7, 0.9, 5.8], 0.22);
  });
  // The beam along its back.
  k.hull('base', S([[4.9, 0.5, 4.95], [4.9, 1.25, 4.8], [0.2, 0.5, 6.0], [0.2, 1.25, 5.85], [4.8, 0.55, 4.5], [4.8, 1.15, 4.4], [0.2, 0.55, 5.5], [0.2, 1.15, 5.4]]), 0.07, { b: false });
  // What is left of the torn corner, bent back, and a patch welded on beside it.
  k.hull('steel', [[-3.7, 1.3, 5.85], [-4.5, 1.3, 5.6], [-3.75, 1.3, 5.3], [-4.4, 1.3, 5.1], [-3.9, 1.8, 5.2], [-3.8, 1.7, 4.9]], 0.04, { a: 0 });
  k.hull('base', [onFace(1.9, 0.5, 0.13), onFace(3.3, 0.75, 0.13), onFace(2.1, -0.75, 0.13), onFace(3.4, -0.55, 0.13), onFace(2, 0, -0.3), onFace(3.3, 0, -0.3)], 0.03, { b: false });
  scrape(k, [-4.9, 0.4], [-2.6, -0.7], 0.11);
  scrape(k, [-4.4, 0.0], [-2.9, -0.75], 0.07);
  scrape(k, [-1.7, 1.0], [0.4, -0.2], 0.1);
  scrape(k, [-1.2, -0.9], [1.7, -1.35], 0.12);
  scrape(k, [3.8, 0.9], [4.9, -0.8], 0.12);
  scrape(k, [4.2, 0.95], [5.0, -0.2], 0.07);
}
