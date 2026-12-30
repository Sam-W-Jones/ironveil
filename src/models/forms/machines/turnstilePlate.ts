import type { Point } from '../../hull';
import type { Kit } from '../../kit';
import type { Role } from '../../roles';
import { B } from '../../shapes';
import { polar } from './round';

/** Where the plate is hung on the drum: in front of it, half way up, so that it falls about its own middle. */
export const PLATE_AT: Point = [0, 3.2, 5.7];

/** How far round each slab reaches from its middle, and the angle between two of them. */
const HALF = 0.252;
const STEP = 0.52;

/** A narrow slab at each end, low enough to pass under an arm, brings the plate to within 6 degrees of the half circle that stops shots. */
const END_HALF = 0.045;
const END_AT = STEP * 2 + HALF + END_HALF + 0.01;

/** A slab's outline seen from its end: how high, how far out from the drum's middle, and how thick. It leans in at its top, so that its paint shows from above. */
const FOOT = [-2.95, 6.1, 0.4] as const;
const BELLY = [-1.7, 6.55, 0.5] as const;
const SHOULDER = [0.9, 6.4, 0.55] as const;
const TOP = [2.9, 5.35, 0.75] as const;
/** The middle one stops short: the front arm fires over it. */
const NOTCH = [1.45, 6.1, 0.6] as const;

type Step = readonly [y: number, out: number, thick: number];

/** A point on the plate, `angle` round from ahead. */
const on = (angle: number, y: number, out: number): Point => {
  const [x, , z] = polar(out, angle, 0);
  return [x, y, z - PLATE_AT[2]];
};

function slab(k: Kit, role: Role, at: number, low: Step, high: Step, half = HALF): void {
  const wall = ([y, out, thick]: Step): Point[] => [
    on(at - half, y, out), on(at, y, out + 0.06), on(at + half, y, out), on(at - half, y, out - thick), on(at + half, y, out - thick),
  ];
  k.hull(role, [...wall(low), ...wall(high)], 0.07, { b: false });
}

/** The plate over the front half of the drum: five slabs side by side, each in three lengths, and a low narrow one at each end. */
export const turnstilePlate = (k: Kit): void => {
  for (let i = -2; i <= 2; i++) {
    const at = i * STEP;
    slab(k, i === 1 ? 'base' : 'plate', at, FOOT, BELLY);
    slab(k, 'plate', at, BELLY, SHOULDER);
    slab(k, 'plate', at, SHOULDER, i === 0 ? NOTCH : TOP);
    // What holds it: a bracket behind each slab, and a bar along them.
    k.hull('dark', [-0.07, 0.07].flatMap((s) => [on(at + s, -1.4, 6.1), on(at + s, 0.5, 6.0), on(at + s, -0.9, 5.0), on(at + s, 0.1, 5.0)]), 0.04, { a: 0 });
    // A dark mark low on each, all pointing inward to the notch.
    const lean = Math.sign(i) * 0.12;
    if (i !== 0) {
      for (const s of [-0.1, 0.08]) {
        k.hull('accent', [
          on(at + s - 0.045, -1.35, 6.66), on(at + s + 0.045, -1.35, 6.66), on(at + s - 0.045 - lean, 0.1, 6.6), on(at + s + 0.045 - lean, 0.1, 6.6),
          on(at + s, -1.35, 6.3), on(at + s - lean, 0.1, 6.3),
        ], 0.02, { a: 0 });
      }
    }
  }
  // Ribs over the seams, worn bright.
  for (const at of [-1.5, -0.5, 0.5, 1.5]) {
    const angle = at * STEP;
    const rib = ([y, out]: Step | readonly [number, number], over: number): Point[] =>
      [-0.02, 0.02].map((s) => on(angle + s, y, out + over));
    k.hull('steel', [...rib(BELLY, 0.14), ...rib(SHOULDER, 0.14), ...rib(BELLY, -0.2), ...rib(SHOULDER, -0.2)], 0.03, { a: 0 });
    k.hull('steel', [...rib(SHOULDER, 0.14), ...rib([1.45, 6.1], 0.13), ...rib(SHOULDER, -0.2), ...rib([1.45, 6.1], -0.2)], 0.03, { a: 0 });
  }
  // Its ends are capped, and a cheek stands each side of the notch.
  for (const side of [-1, 1]) {
    slab(k, 'plate', side * END_AT, FOOT, BELLY, END_HALF);
    slab(k, 'plate', side * END_AT, BELLY, SHOULDER, END_HALF);
    const end = side * (END_AT + END_HALF);
    k.hull('light', [0.01, 0.06].flatMap((s) => [on(end + side * s, -2.6, 6.3), on(end + side * s, 1.0, 6.45), on(end + side * s, -2.6, 5.75), on(end + side * s, 1.0, 5.75)]), 0.04, { a: 0 });
    // The tall part ends where an arm may stand.
    const tall = side * (STEP * 2 + HALF);
    k.hull('light', [0.01, 0.06].flatMap((s) => [on(tall + side * s, 1.0, 6.45), on(tall + side * s, 1.0, 5.75), on(tall + side * s, 2.4, 5.3)]), 0.04, { a: 0 });
    k.hull('steel', [0, 0.03].flatMap((s) => [on(side * (HALF + s), 1.4, 6.2), on(side * (HALF + s), 2.95, 5.4), on(side * (HALF + s), 1.4, 5.4), on(side * (HALF + s), 2.95, 4.75)]), 0.02, { a: 0 });
  }
  // Where shots have gone in.
  for (const [angle, y, size] of [[-0.95, 0.5, 0.2], [-0.8, -0.9, 0.14], [-0.4, 0.2, 0.16], [0.62, 0.55, 0.22], [1.2, -0.4, 0.15], [0.1, 0.75, 0.13]] as const) {
    k.at(on(angle, y, 6.52), [0, angle, 0], () => {
      k.cyl('steel', [0, 0, -0.1], [0, 0, 0.07], size * 1.5, size * 1.2, 8, { flat: true });
      k.cyl('dark', [0, 0, 0.05], [0, 0, 0.08], size * 0.8, size * 0.7, 8);
    });
  }
  // A strip that lights as a phase ends.
  k.hull('glow', B(1.5, 0.12, 0.08, { y: 0.45, z: 6.62 - PLATE_AT[2] }), 0.01, { a: 0 });
};
