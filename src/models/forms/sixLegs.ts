import type { Kit } from '../kit';
import type { MachineLeg } from '../machine';
import { B, S } from '../shapes';
import { foot as hoof, pelvis, shin as slimShin, thigh as slimThigh } from './quadLegs';

/**
 * The shapes of the six-legged lower body: the four-legged one's, thicker,
 * with plate over them. Its measurements are in src/models/sixLegs.ts.
 */

/** How much thicker than the four's its legs are. */
const GIRTH = 1.5;

const thicker = (k: Kit, draw: () => void): void => {
  k.at([0, 0, 0], 0, draw, [GIRTH, 1, GIRTH]);
};

/** The hip frame, with a yoke for each of `legs` and slabs of armour between them. */
export const hipFrame = (k: Kit, legs: readonly MachineLeg[]): void => {
  pelvis(k, legs);
  // A long deck over the yokes, lower ahead and behind than in the middle.
  k.hull(
    'base',
    S([
      [0.7, 0.3, 1.5], [1.35, 0.26, 0.8], [1.5, 0.24, -0.7], [0.9, 0.3, -1.7], [0.6, -0.06, 2.05],
      [1.5, -0.02, 1.0], [1.66, -0.04, -0.8], [0.9, -0.02, -2.1],
    ]),
    0.06,
  );
  k.both(() => {
    // Skirt plates hang between one leg and the next.
    for (const z of [0.98, -0.98]) {
      k.hull(
        'base',
        [
          [1.5, 0.04, z - 0.32], [1.5, 0.04, z + 0.32], [1.95, -0.16, z - 0.26],
          [1.95, -0.16, z + 0.26], [2.02, -0.86, z - 0.2], [2.02, -0.86, z + 0.2],
          [1.6, -0.9, z - 0.24], [1.6, -0.9, z + 0.24],
        ],
        0.05,
        { a: 0.1 },
      );
      k.hull('steel', B(0.1, 0.12, 0.46, { x: 1.9, y: -0.14, z }), 0.02, { a: 0 });
    }
    // Exhausts, lying back along the deck.
    k.cyl('dark', [0.62, 0.42, -1.1], [0.72, 0.36, -2.2], 0.17, 0.2, 16);
    k.cyl('steel', [0.72, 0.36, -2.14], [0.73, 0.355, -2.3], 0.23, 0.23, 16);
  });
  const nose = k.hull(
    'base',
    S([
      [0.34, 0.2, 2.0], [0.5, -0.14, 2.3], [0.42, -0.72, 2.0], [0.4, 0.1, 1.5], [0.4, -0.7, 1.4],
    ]),
    0.045,
    { plain: true },
  );
  k.decal(nose, [0, 0.4, 1], '6', 0.4, 0.3);
};

export const thigh = (k: Kit, length: number): void => {
  thicker(k, () => slimThigh(k, length));
  // A slab over the top of each, which is what is seen from above.
  k.hull(
    'base',
    S([
      [0.4, 0.2, 0.62], [0.56, -0.5, 1.02], [0.5, -length + 0.75, 0.98], [0.3, -length + 0.3, 0.7],
      [0.36, 0.1, 0.4], [0.5, -length + 0.8, 0.6],
    ]),
    0.05,
    { a: 0.1 },
  );
  k.hull('steel', B(1.12, 0.14, 0.2, { y: -length * 0.52, z: 1.0 }), 0.02, { a: 0 });
};

export const shin = (k: Kit, length: number): void => {
  thicker(k, () => slimShin(k, length));
  // A greave down the outside, and the jack that takes the weight.
  k.hull(
    'base',
    S([
      [0.42, 0.34, 0.62], [0.56, -0.2, 0.96], [0.5, -1.3, 0.94], [0.3, -length + 0.8, 0.62],
      [0.4, 0.2, 0.3], [0.46, -1.3, 0.44],
    ]),
    0.05,
  );
  k.piston([0, -0.8, -0.86], [0, -length + 0.05, -0.42], 0.12);
};

export const foot = (k: Kit, height: number): void => {
  k.at([0, 0, 0], 0, () => hoof(k, height), [GIRTH, 1, GIRTH]);
  // A round pad under the toes spreads the weight.
  k.lathe('dark', [[0.7, -height + 0.24], [0.96, -height + 0.14], [0.98, -height], [0, -height]], 12);
};
