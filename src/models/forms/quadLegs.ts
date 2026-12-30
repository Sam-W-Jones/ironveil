import type { Kit } from '../kit';
import type { MachineLeg } from '../machine';
import { B, S } from '../shapes';
import { circle, TAU } from './machines/round';

/** The shapes of the four-legged lower body. Its measurements are in src/models/quadLegs.ts. */

/** The hip frame, with a yoke at each corner for one of `legs`. */
export const pelvis = (k: Kit, legs: readonly MachineLeg[]): void => {
  k.hull('dark', [...circle(8, 1.0, -0.55, TAU / 16), ...circle(8, 1.15, 0.1, TAU / 16)], 0.05, {
    a: 0,
  });
  // The turning ring the core sits on.
  k.cyl('dark', [0, 0.1, 0], [0, 0.72, 0], 0.62, 0.56, 28);
  k.cyl('steel', [0, 0.5, 0], [0, 0.6, 0], 0.68, 0.68, 32);
  k.hull(
    'base',
    [
      ...circle(8, 1.42, -0.12, TAU / 16),
      ...circle(8, 1.46, 0.08, TAU / 16),
      ...circle(8, 0.95, 0.42, TAU / 16),
    ],
    0.05,
  );
  // A chin in front and a counterweight behind, so that it has a front.
  k.hull(
    'base',
    S([
      [0.42, 0.3, 1.2], [0.6, -0.05, 1.5], [0.36, -0.7, 1.3], [0.2, -0.05, 1.78], [0.5, 0.05, 1.0],
      [0.36, -0.6, 0.9],
    ]),
    0.045,
  );
  k.hull(
    'accent',
    S([
      [0.14, 0.12, 1.66], [0.18, -0.06, 1.8], [0.08, -0.42, 1.6], [0.14, -0.05, 1.5],
    ]),
    0.02,
    { a: 0 },
  );
  k.hull(
    'light',
    S([
      [0.55, 0.26, -1.1], [0.66, -0.3, -1.6], [0.5, -0.7, -1.4], [0.5, 0.1, -1.75],
      [0.5, -0.5, -0.9],
    ]),
    0.045,
  );
  k.at([0, -0.1, -1.72], [0.14, Math.PI, 0], () => k.vent(0.66, 0.4, 5));
  k.hull('dark', [...circle(6, 0.7, -0.5), ...circle(6, 0.42, -1.0)], 0.04, { a: 0 });
  k.cyl('steel', [0, -1.12, 0], [0, -0.96, 0], 0.26, 0.3, 18);
  for (const { hip, toe = 0 } of legs) {
    // A yoke at each corner holds one hip.
    k.at([0, 0, 0], [0, toe, 0], () => {
      const reach = Math.hypot(hip[0], hip[2]);
      k.hull('dark', B(0.5, 0.5, 0.9, { y: -0.45, z: reach - 0.55 }), 0.05, { a: 0 });
      k.both(() =>
        k.hull(
          'base',
          [
            [0.36, 0.12, reach - 0.7], [0.62, 0.06, reach - 0.6], [0.36, -0.5, reach - 0.7],
            [0.62, -0.46, reach - 0.6], [0.38, 0.14, reach + 0.12], [0.6, 0.08, reach + 0.1],
            [0.38, -0.42, reach + 0.3], [0.6, -0.38, reach + 0.26],
          ],
          0.04,
          { a: 0.08 },
        ),
      );
    });
  }
  k.both(() => {
    k.tube(
      'dark',
      [
        [0.5, -0.5, 0.9], [0.95, -0.7, 0.7], [1.0, -0.7, -0.6], [0.55, -0.5, -0.95],
      ],
      0.075,
      0.05,
    );
    k.hull(
      'accent',
      [
        [1.22, 0.2, 0.34], [1.5, -0.04, 0.38], [1.22, 0.2, -0.34], [1.5, -0.04, -0.38],
        [1.2, 0, 0.3], [1.2, 0, -0.3],
      ],
      0.025,
      { a: 0 },
    );
  });
};

export const thigh = (k: Kit, length: number): void => {
  k.joint([-0.34, 0, 0], [0.34, 0, 0], 0.4);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.24);
  k.hull(
    'base',
    S([
      [0.32, 0.12, 0.42], [0.46, -0.7, 0.6], [0.34, -length + 0.35, 0.44], [0.32, 0.05, -0.36],
      [0.44, -0.8, -0.44], [0.32, -length + 0.45, -0.32],
    ]),
    0.05,
  );
  // A second plate along the top, which is the side seen from above.
  k.hull(
    'base',
    S([
      [0.24, -0.1, 0.5], [0.36, -0.7, 0.72], [0.22, -length + 0.6, 0.62], [0.2, -0.5, 0.8],
      [0.24, -0.4, 0.4],
    ]),
    0.04,
  );
  k.hull(
    'accent',
    S([
      [0.1, -0.5, 0.78], [0.13, -0.8, 0.82], [0.07, -1.25, 0.76], [0.1, -0.8, 0.6],
    ]),
    0.02,
    { a: 0 },
  );
  k.both(() => k.piston([0.2, -0.4, -0.5], [0.18, -length - 0.05, -0.36], 0.07));
};

export const shin = (k: Kit, length: number): void => {
  k.both(() => k.joint([0.04, 0, 0], [0.42, 0, 0], 0.4));
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.2);
  // The cap over the knee.
  k.hull(
    'base',
    S([
      [0.3, 0.46, 0.3], [0.4, 0.04, 0.66], [0.26, -0.5, 0.64], [0.32, 0.4, -0.1],
      [0.34, -0.46, 0.1],
    ]),
    0.05,
  );
  k.hull(
    'accent',
    S([
      [0.18, 0.4, 0.46], [0.24, 0.16, 0.66], [0.18, 0.14, 0.4],
    ]),
    0.02,
    { a: 0 },
  );
  // Broad below the knee, then a blade down to the ankle.
  k.hull(
    'base',
    S([
      [0.38, -0.45, 0.36], [0.5, -0.95, 0.46], [0.24, -length + 0.4, 0.28], [0.36, -0.4, -0.36],
      [0.46, -1.05, -0.62], [0.22, -length + 0.5, -0.26],
    ]),
    0.05,
  );
  k.hull(
    'base',
    S([
      [0.24, -0.7, 0.44], [0.32, -1.1, 0.54], [0.14, -length + 0.7, 0.42], [0.18, -1.0, 0.66],
    ]),
    0.035,
    { a: 0.08 },
  );
  k.at([0, -1.15, -0.62], [0.08, Math.PI, 0], () => k.vent(0.42, 0.4, 5));
  k.both(() => k.piston([0.26, -1.4, -0.4], [0.18, -length + 0.02, -0.28], 0.055));
};

/** A splayed hoof: three toes ahead and a spur behind. */
export const foot = (k: Kit, height: number): void => {
  k.both(() => k.joint([0.03, 0, 0], [0.32, 0, 0], 0.27));
  k.hull(
    'dark',
    S([
      [0.28, -0.05, 0.3], [0.34, -height + 0.12, 0.42], [0.28, -0.05, -0.3],
      [0.34, -height + 0.12, -0.36],
    ]),
    0.04,
    { a: 0 },
  );
  k.hull(
    'base',
    S([
      [0.22, 0.26, 0.32], [0.3, -0.1, 0.5], [0.26, -0.36, 0.66], [0.22, 0.22, 0.08],
      [0.28, -0.3, 0.14],
    ]),
    0.035,
  );
  for (const [angle, long] of [
    [0, 1.12], [0.75, 0.95], [-0.75, 0.95], [Math.PI, 0.8],
  ] as const) {
    k.at([0, 0, 0], [0, angle, 0], () =>
      k.hull(
        'base',
        S([
          [0.18, -0.3, 0.3], [0.24, -height + 0.24, 0.62], [0.13, -height, long],
          [0.26, -height, 0.3], [0.13, -height + 0.14, long - 0.06], [0.16, -0.4, 0.12],
        ]),
        0.035,
        { a: 0.07 },
      ),
    );
  }
  k.hull(
    'accent',
    S([
      [0.09, -height + 0.32, 0.6], [0.12, -height + 0.2, 0.92], [0.08, -height + 0.14, 0.7],
    ]),
    0.015,
    { a: 0 },
  );
};
