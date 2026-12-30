import type { Kit } from '../kit';
import type { Point } from '../hull';
import type { PartModel } from '../part';
import { S } from '../shapes';

/**
 * What a melee arm lets fly: the weight of the Wrecking ball and the hook of the
 * Grapple. Each is drawn on its arm while it rests there, and once more by
 * itself, about its own middle, for the stage to put where it is.
 */

const TAU = Math.PI * 2;

/** How big the weight is, in model units. */
export const WEIGHT_RADIUS = 0.9;

/** A heavy faceted ball, banded about the middle, with blunt studs all round. */
export function drawWeight(k: Kit, r = WEIGHT_RADIUS): void {
  k.lathe(
    'dark',
    [
      [0, -r], [r * 0.5, -r * 0.88], [r * 0.86, -r * 0.5], [r, 0], [r * 0.86, r * 0.5],
      [r * 0.5, r * 0.88], [0, r],
    ],
    8,
    { flat: true, ph: 0.5 },
  );
  k.lathe(
    'accent',
    [
      [r * 0.96, -r * 0.2], [r * 1.09, -r * 0.16], [r * 1.09, r * 0.16], [r * 0.96, r * 0.2],
    ],
    8,
    { flat: true, ph: 0.5 },
  );
  const stud = (at: Point, turn: Point): void => {
    k.at(at, turn, () =>
      k.lathe('steel', [[r * 0.26, 0], [r * 0.24, r * 0.16], [r * 0.1, r * 0.4], [0, r * 0.42]], 6, {
        flat: true,
      }),
    );
  };
  stud([0, r * 0.9, 0], [0, 0, 0]);
  stud([0, -r * 0.9, 0], [Math.PI, 0, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    // A stud points along +y, so it is laid over and then turned about.
    k.at([0, 0, 0], [0, a, 0], () => stud([0, 0, r * 0.94], [Math.PI / 2, 0, 0]));
  }
  k.lathe('glow', [[r * 0.8, r * 0.52], [r * 0.7, r * 0.66]], 8, { flat: true, ph: 0.5 });
}

/** Three curved claws round a pointed hub, open toward +z. */
export function drawHook(k: Kit, s = 1): void {
  k.cyl('steel', [0, 0, -0.3 * s], [0, 0, 0.35 * s], 0.13 * s, 0.1 * s, 10);
  k.cyl('accent', [0, 0, -0.42 * s], [0, 0, -0.2 * s], 0.2 * s, 0.17 * s, 8);
  k.cyl('glow', [0, 0, -0.2 * s], [0, 0, -0.12 * s], 0.19 * s, 0.19 * s, 8);
  for (let i = 0; i < 3; i++) {
    k.at([0, 0, 0], [0, 0, (i / 3) * TAU], () => {
      k.hull(
        'light',
        S([
          [0.06 * s, 0.08 * s, 0.1 * s], [0.07 * s, 0.12 * s, 0.34 * s],
          [0.06 * s, 0.6 * s, 0.3 * s], [0.05 * s, 0.56 * s, 0.52 * s],
        ]),
        0.015,
        { a: 0 },
      );
      k.hull(
        'steel',
        S([
          [0.05 * s, 0.62 * s, 0.3 * s], [0.045 * s, 0.52 * s, 0.5 * s],
          [0.012 * s, 0.34 * s, 1.0 * s], [0.03 * s, 0.6 * s, 0.7 * s],
        ]),
        0.01,
        { a: 0 },
      );
    });
  }
}

/** The two of them loose. One object each, for good: see PartModel. */
export const LOOSE_WEIGHT: PartModel = {
  seeds: { main: 951, sub: 952, recoil: 953 },
  form: (k) => drawWeight(k),
};
export const LOOSE_HOOK: PartModel = {
  seeds: { main: 961, sub: 962, recoil: 963 },
  form: (k) => drawHook(k, 1.15),
};
