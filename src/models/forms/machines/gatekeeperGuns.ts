import type { Kit } from '../../kit';
import { B, S } from '../../shapes';

/** Where each barrel of an array lies, from the axle: how far out and how high. */
const BARRELS = [
  [3.85, 0.42],
  [4.65, 0.42],
  [4.25, -0.32],
] as const;

/** The housings of the two arrays, which tip up and down about their axle. */
const cradle = (k: Kit): void => {
  k.both(() => {
    k.joint([3.0, 0, 0], [3.5, 0, 0], 0.85);
    k.hull(
      'base',
      [
        [3.4, 0.95, 1.4], [5.1, 0.8, 1.4], [3.4, -0.85, 1.4], [5.0, -0.7, 1.4], [3.4, 1.05, -1.6], [5.2, 0.85, -1.4],
        [3.4, -0.85, -1.5], [5.1, -0.75, -1.3], [3.6, 0.7, -2.3], [4.8, 0.6, -2.2], [3.6, -0.6, -2.2], [4.8, -0.5, -2.1],
      ],
      0.09,
      { b: false },
    );
    k.hull('plate', [[3.6, 1.0, 1.2], [4.95, 0.86, 1.2], [3.6, 1.08, -1.4], [5.0, 0.9, -1.2], [3.8, 1.24, 0.8], [4.7, 1.14, 0.8], [3.8, 1.3, -1.0], [4.7, 1.2, -0.9]], 0.06, { b: false });
    k.hull('accent', [[5.1, 0.6, 1.1], [5.34, 0.45, 0.9], [5.06, -0.5, 1.1], [5.3, -0.4, 0.9], [5.18, 0.6, -1.1], [5.36, 0.45, -0.9], [5.1, -0.5, -1.0], [5.3, -0.4, -0.9]], 0.05, { a: 0 });
    // The face the barrels come through, and the belt that feeds them.
    k.hull('dark', B(1.7, 1.6, 0.5, { x: 4.25, y: -0.75, z: 1.5 }), 0.06, { a: 0 });
    k.at([4.25, 0.05, -2.24], [0, Math.PI, 0], () => k.vent(0.9, 0.7, 5));
    k.tube('dark', [[3.7, -0.7, -1.0], [3.5, -1.3, -0.8], [3.0, -1.3, -0.4], [2.7, -0.6, -0.2]], 0.22, 0.24);
  });
};

/** Three barrels a side, which slide back together. */
const barrels = (k: Kit): void => {
  for (const [x, y] of BARRELS) {
    k.both(() => {
      k.cyl('dark', [x, y, 1.6], [x, y, 2.7], 0.34, 0.31, 16);
      k.cyl('steel', [x, y, 2.6], [x, y, 5.2], 0.22, 0.2, 16);
      k.cyl('dark', [x, y, 3.3], [x, y, 3.46], 0.28, 0.28, 16);
      k.cyl('base', [x, y, 4.7], [x, y, 5.6], 0.33, 0.33, 8, { flat: true, ph: 0.5 });
      k.cyl('glow', [x, y, 5.59], [x, y, 5.63], 0.17, 0.17, 12);
      k.muzzle([x, y, 5.68], [0, 0, 1], 1.5);
    });
  }
  // A clamp ties each three together.
  k.both(() => k.hull('light', [[3.5, 0.72, 2.95], [5.0, 0.72, 2.95], [4.6, -0.66, 2.95], [3.9, -0.66, 2.95], [3.5, 0.72, 3.3], [5.0, 0.72, 3.3], [4.6, -0.66, 3.3], [3.9, -0.66, 3.3]], 0.05, { a: 0 }));
};

export const gatekeeperGuns = { cradle, barrels };

/** The radar on the bridge, which pans from side to side. */
export const gatekeeperRadar = (k: Kit): void => {
  k.cyl('dark', [0, -0.1, 0], [0, 0.3, 0], 0.2, 0.16, 12);
  k.hull('light', S([[1.3, 0.2, 0.0], [1.2, 0.85, -0.16], [0.4, 0.15, 0.3], [0.4, 0.95, 0.12], [0.4, 0.2, 0.1], [1.2, 0.4, -0.2]]), 0.04, { a: 0.2, b: false });
  k.hull('steel', B(2.2, 0.08, 0.08, { y: 0.5, z: 0.5 }), 0.02, { a: 0 });
  k.both(() => k.cyl('steel', [0.9, 0.5, 0.1], [0.9, 0.54, 0.5], 0.03, 0.03, 6));
};
