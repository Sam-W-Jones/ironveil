import type { PartForm } from '../part';
import { B, oct, P, S } from '../shapes';
import { drawWeight } from './loose';

const TAU = Math.PI * 2;

/** Wrecking Ball: a winch on a short boom, and the weight that hangs from its fork. */
export const wreckingBall: PartForm = (k, sub) => {
  k.hull('dark', B(0.2, 0.52, 0.28, { y: -0.5 }), 0.03, { a: 0 });
  // The winch, across the arm.
  k.at([0, 0.06, -0.1], [0, 0, Math.PI / 2], () => {
    k.cyl('dark', [0, -0.34, 0], [0, 0.34, 0], 0.34, 0.34, 20);
    for (let i = 0; i < 6; i++) {
      const y = -0.25 + i * 0.1;
      k.cyl('steel', [0, y, 0], [0, y + 0.06, 0], 0.385, 0.385, 20);
    }
    for (const y of [-0.44, 0.34]) {
      k.lathe('light', [[0, y], [0.52, y], [0.56, y + 0.05], [0.52, y + 0.1], [0, y + 0.1]], 10, {
        flat: true,
      });
    }
    k.cyl('accent', [0, 0.42, 0], [0, 0.5, 0], 0.22, 0.18, 10);
    k.cyl('glow', [0, 0.49, 0], [0, 0.52, 0], 0.1, 0.1, 10);
  });
  // The boom, its fork and the wheel the chain runs over.
  k.both(() => {
    k.hull(
      'light',
      [
        [0.12, -0.12, 0.2], [0.3, -0.12, 0.2], [0.12, 0.34, 0.2], [0.3, 0.3, 0.2],
        [0.1, -0.06, 1.5], [0.2, -0.06, 1.5], [0.1, 0.16, 1.55], [0.2, 0.14, 1.55],
      ],
      0.03,
    );
    k.hull('accent', B(0.05, 0.16, 0.7, { x: 0.27, z: 0.75 }), 0.015, { a: 0 });
  });
  k.hull('dark', B(0.24, 0.12, 0.9, { z: 0.62 }), 0.02, { a: 0 });
  k.at([0, 0.05, 1.5], [0, 0, Math.PI / 2], () =>
    k.cyl('steel', [0, -0.12, 0], [0, 0.12, 0], 0.17, 0.17, 14),
  );
  k.tube(
    'steel',
    [
      [0, 0.44, -0.1], [0, 0.4, 0.5], [0, 0.26, 1.2], [0, 0.22, 1.5],
    ],
    0.05,
  );
  sub('load', [0, 0.02, 2.75], (ball) => {
    ball.cyl('steel', [0, 0, -1.3], [0, 0, -0.8], 0.07, 0.07, 8);
    ball.at([0, 0, 0], [Math.PI / 2, 0, 0], () => drawWeight(ball));
  });
};

/** Rip Saw: a motor with one great toothed disc, lying flat so that it is seen whole from above. */
export const ripSaw: PartForm = (k, sub) => {
  k.hull('dark', B(0.22, 0.5, 0.28, { y: -0.52, z: -0.05 }), 0.03, { a: 0 });
  k.hull(
    'light',
    S([
      [0.32, -0.26, -0.8], [0.36, 0.3, -0.8], [0.34, 0.4, 0.3], [0.32, -0.3, 0.4],
      [0.2, 0.46, -0.3],
    ]),
    0.05,
  );
  k.hull('accent', S([[0.26, -0.22, -1.2], [0.28, 0.24, -1.2], [0.33, 0.28, -0.76], [0.31, -0.24, -0.76]]), 0.04, {
    a: 0.1,
  });
  k.at([0, 0.02, -1.22], [0, Math.PI, 0], () => k.vent(0.4, 0.34, 4));
  // The arm that holds the disc, over and under it.
  k.hull(
    'light',
    S([
      [0.24, 0.12, 0.3], [0.22, 0.3, 0.3], [0.16, 0.13, 2], [0.14, 0.26, 2], [0.1, 0.32, 0.9],
    ]),
    0.03,
  );
  k.hull('dark', S([[0.22, -0.3, 0.3], [0.2, -0.12, 0.3], [0.12, -0.24, 1.7], [0.12, -0.12, 1.7]]), 0.03, {
    a: 0,
  });
  // The guard over its near third.
  k.at([0, 0.22, 2], [-Math.PI / 2, 0, 0], () =>
    k.hull('accent', P([[-0.72, -1.2], [0.72, -1.2], [1.2, -0.5], [-1.2, -0.5]], 0, 0.1, 0.94), 0.02, {
      a: 0.1,
    }),
  );
  k.both(() => k.hull('glow', B(0.03, 0.05, 0.9, { x: 0.26, y: 0.12, z: 0.85 }), 0.006, { a: 0 }));
  sub('spin', [0, 0, 2], (disc) => {
    disc.lathe('steel', [[0, -0.05], [1.12, -0.035], [1.16, 0], [1.12, 0.035], [0, 0.05]], 28);
    disc.lathe('accent', [[0, 0.04], [0.5, 0.05], [0.52, 0.075], [0, 0.09]], 8, { flat: true });
    disc.lathe('glow', [[0.74, 0.056], [0.86, 0.052]], 28);
    disc.cyl('dark', [0, -0.2, 0], [0, 0.24, 0], 0.17, 0.15, 8);
    for (let i = 0; i < 14; i++) {
      disc.at([0, 0, 0], [0, (i / 14) * TAU, 0], () =>
        disc.hull(
          'light',
          [
            [-0.16, -0.04, 1.04], [0.22, -0.04, 1.04], [-0.16, 0.04, 1.04], [0.22, 0.04, 1.04],
            [0.26, -0.02, 1.45], [0.26, 0.02, 1.45],
          ],
          0.008,
          { a: 0 },
        ),
      );
    }
  });
};

/** Shock Maul: a long haft and a great square head, with a coil at each face. */
export const shockMaul: PartForm = (k) => {
  k.cyl('dark', [0, 0, -1.1], [0, 0, 3.1], 0.1, 0.1, 12);
  for (let i = 0; i < 6; i++) {
    k.cyl('steel', [0, 0, -0.5 + i * 0.18], [0, 0, -0.43 + i * 0.18], 0.13, 0.13, 12);
  }
  k.hull('accent', B(0.24, 0.24, 0.3, { z: -1.15 }), 0.05, { a: 0 });
  k.both(() => k.tube('dark', [[0.13, 0.05, 0.7], [0.26, 0.1, 1.4], [0.24, 0.1, 2.2], [0.2, 0.1, 2.9]], 0.05));
  k.at([0, 0, 1.2], 0, () => k.hull('light', B(0.26, 0.3, 0.7, { tw: 0.8 }), 0.04, { a: 0.1 }));
  // The head lies across the haft, up and down, so a blow lands on its lower face.
  k.at([0, 0, 3.35], 0, () => {
    k.hull('light', P(oct(0.52, 0.46, 0.16), -0.5, 0.5, 1), 0.05);
    for (const way of [1, -1]) {
      k.at([0, way * 0.62, 0], [way > 0 ? 0 : Math.PI, 0, 0], () => {
        k.lathe('accent', [[0.36, -0.2], [0.58, -0.14], [0.62, 0.12], [0.5, 0.2], [0, 0.2]], 8, {
          flat: true,
          ph: 0.5,
        });
        k.lathe('glow', [[0.4, 0.21], [0.3, 0.215]], 8, { flat: true, ph: 0.5 });
        k.lathe('steel', [[0.26, 0.18], [0.24, 0.32], [0, 0.34]], 8, { flat: true, ph: 0.5 });
      });
    }
    k.both(() => {
      k.hull('dark', B(0.12, 0.5, 0.62, { x: 0.54 }), 0.03, { a: 0 });
      k.hull('glow', B(0.03, 0.36, 0.07, { x: 0.61, z: 0.14 }), 0.006, { a: 0 });
      k.hull('glow', B(0.03, 0.36, 0.07, { x: 0.61, z: -0.14 }), 0.006, { a: 0 });
    });
  });
};
