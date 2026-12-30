import type { ArmShape } from '../../arms';
import type { Kit } from '../../kit';
import { B, S } from '../../shapes';

/**
 * One arm of the Turnstile, along +z from its hinge: a housing with two lamps
 * on it, and two barrels that slide back. The hinge is a drum that rests on
 * the rail, so that the arm can tip up and go round without a mount.
 */

/** How far to each side of the middle a barrel lies. */
const APART = 0.46;

const draw = (k: Kit): void => {
  k.cyl('dark', [-1.14, 0, 0], [1.14, 0, 0], 0.5, 0.5, 18);
  k.both(() => {
    k.cyl('base', [0.98, 0, 0], [1.3, 0, 0], 0.62, 0.56, 12, { flat: true });
    k.joint([1.2, 0, 0], [1.44, 0, 0], 0.34);
    // The belt that feeds it, down into the housing behind.
    k.tube('dark', [[0.44, 0.1, -0.5], [0.5, 0.14, -1.0], [0.46, -0.1, -1.5]], 0.22, 0.2);
  });
  k.hull('base', S([[0.86, -0.7, -0.5], [0.94, 0.4, -0.8], [0.9, -0.66, 2.3], [0.94, 0.42, 2.3], [0.62, 0.72, -0.6], [0.66, 0.74, 2.0]]), 0.08, { b: false });
  k.hull('plate', S([[0.6, 0.7, -0.4], [0.62, 0.72, 1.75], [0.5, 0.9, -0.1], [0.5, 0.92, 1.4]]), 0.05, { b: false });
  k.both(() => {
    // Lit while it is in use: see arms.ts.
    k.hull('glow', B(0.13, 0.12, 1.5, { x: 0.76, y: 0.62, z: 0.95 }), 0.02, { a: 0 });
    k.hull('light', [[0.92, -0.5, 0.4], [1.12, -0.42, 0.5], [0.94, 0.3, 0.4], [1.1, 0.2, 0.5], [0.92, -0.5, 2.0], [1.12, -0.42, 1.9], [0.94, 0.3, 2.0], [1.1, 0.2, 1.9]], 0.04, { a: 0 });
  });
  // The collar the barrels run in, and a brace under them.
  k.hull('dark', S([[0.95, -0.42, 2.2], [0.95, 0.42, 2.2], [0.9, -0.4, 2.8], [0.9, 0.4, 2.8]]), 0.06, { a: 0 });
  k.hull('steel', S([[0.2, -0.74, 0.4], [0.2, -0.42, 0.4], [0.14, -0.5, 3.7], [0.14, -0.34, 3.7]]), 0.04, { a: 0 });
};

const slide = (k: Kit): void => {
  k.both(() => {
    k.cyl('steel', [APART, 0, 2.4], [APART, 0, 5.3], 0.25, 0.23, 14);
    k.cyl('dark', [APART, 0, 2.9], [APART, 0, 3.7], 0.34, 0.34, 14);
    k.cyl('base', [APART, 0, 4.85], [APART, 0, 5.75], 0.37, 0.37, 8, { flat: true, ph: 0.5 });
    k.cyl('glow', [APART, 0, 5.74], [APART, 0, 5.78], 0.2, 0.2, 12);
    k.muzzle([APART, 0, 5.84], [0, 0, 1], 1.5);
  });
  k.hull('light', S([[0.86, -0.2, 4.1], [0.86, 0.2, 4.1], [0.86, -0.2, 4.4], [0.86, 0.2, 4.4]]), 0.04, { a: 0 });
};

export const turnstileArm: ArmShape = { seed: 7400, draw, slide };
