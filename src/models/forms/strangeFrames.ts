import type { Kit } from '../kit';
import { B, S } from '../shapes';
import { ball, hoop } from './strangeArms';

/**
 * What the strange cores, legs and heads carry over the plain frame they are
 * built on, each drawn about the joint it hangs from: the waist for a core,
 * the knee or the ankle for legs, and the neck for a head.
 */

const TAU = Math.PI * 2;

/** Held breath: a clock's balance, upright behind the shoulders. It is drawn about its own middle. */
export const balanceWheel = (k: Kit): void => {
  k.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
    hoop(k, 'light', 1.62, 0.11, 56);
    hoop(k, 'glow', 1.47, 0.025, 56);
  });
  k.hull('dark', B(3.1, 0.2, 0.08, { tw: 0.92 }), 0.03, { a: 0 });
  // The screws a balance is trimmed with, all round the rim, and one weight that is not like them.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    k.at([Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0], [0, 0, a - Math.PI / 2], () =>
      k.cyl('steel', [0, -0.04, 0], [0, 0.16, 0], 0.075, 0.075, 10),
    );
  }
  k.at([0, 1.62, 0], 0, () => k.hull('accent', B(0.5, 0.36, 0.3, { tw: 0.7 }), 0.04, { a: 0 }));
  k.cyl('steel', [0, 0, -0.16], [0, 0, 0.16], 0.16, 0.16, 18);
};

/** The post the balance turns on. */
export const balancePost = (k: Kit): void => {
  k.hull(
    'dark',
    S([
      [0.24, 1.7, -0.5], [0.24, 1.7, -0.86], [0.14, 3.2, -0.62], [0.14, 3.2, -0.84],
    ]),
    0.03,
    { a: 0 },
  );
};

/** Lean core: thin plates standing out all round its chest, as on something made only to lose heat. Its back is left for what it carries there. */
export const leanFins = (k: Kit): void => {
  for (let i = 0; i < 11; i++) {
    // From just before one arm, round the front, to just before the other.
    const a = Math.PI * (0.5 + 0.055 + (i / 10) * 0.89);
    const long = 0.75 + 0.4 * Math.abs(Math.cos(a - Math.PI));
    k.at([0, 1.35, 0], [0, a + Math.PI / 2, 0], () => {
      k.hull(
        i % 2 === 0 ? 'light' : 'accent',
        [
          [0.6, -0.8, -0.022], [0.6, -0.8, 0.022], [0.6, 0.72, -0.022], [0.6, 0.72, 0.022],
          [0.8 + long, -0.35, -0.014], [0.8 + long, -0.35, 0.014], [0.7 + long, 0.95, -0.014],
          [0.7 + long, 0.95, 0.014],
        ],
        0.008,
        { a: 0 },
      );
      k.hull('glow', B(0.05, 1.1, 0.06, { x: 0.76 + long * 0.9, y: -0.25 }), 0.006, { a: 0 });
    });
  }
};

/** Open frame: a bare tower of struts to carry a gun over the back, and a socket where the head was. */
export const gunTower = (k: Kit): void => {
  k.both(() => {
    k.cyl('steel', [1.15, 1.7, -0.5], [0.42, 4.55, -1.1], 0.085, 0.085, 12);
    k.cyl('steel', [0.95, 1.5, -1.25], [0.36, 4.55, -1.35], 0.085, 0.085, 12);
    k.cyl('steel', [1.15, 1.7, -0.5], [0.66, 2.85, -1.3], 0.055, 0.055, 10);
    k.cyl('steel', [0.95, 1.5, -1.25], [0.78, 2.9, -0.8], 0.055, 0.055, 10);
    k.joint([1.0, 1.62, -0.5], [1.32, 1.62, -0.5], 0.2);
    k.joint([0.84, 1.46, -1.25], [1.16, 1.46, -1.25], 0.2);
    // A rail from the tower out over each shoulder.
    k.cyl('steel', [0.72, 2.95, -0.85], [2.05, 3.2, -0.3], 0.07, 0.07, 12);
    k.cyl('steel', [2.05, 3.2, -0.3], [2.1, 2.3, -0.1], 0.07, 0.07, 12);
  });
  k.cyl('steel', [-0.78, 2.9, -0.8], [0.78, 2.9, -0.8], 0.06, 0.06, 10);
  k.cyl('steel', [-0.66, 2.85, -1.3], [0.66, 2.85, -1.3], 0.06, 0.06, 10);
  k.hull('light', B(1.15, 0.16, 0.62, { y: 4.5, z: -1.2, tw: 0.9, td: 0.9 }), 0.04);
  k.at([0, 4.6, -1.2], 0, () => hoop(k, 'glow', 0.3, 0.03));
  // The pins the two guns turn on: one made for a shoulder has its foot level with the top of them.
  k.cyl('steel', [0, 4.5, -1.18], [0, 5.06, -1.18], 0.2, 0.15, 16);
  k.cyl('steel', [0, 2.4, 0.1], [0, 3.13, 0.1], 0.24, 0.16, 16);
  k.at([0, 2.62, 0.1], 0, () => {
    hoop(k, 'accent', 0.5, 0.09);
    hoop(k, 'glow', 0.36, 0.025);
  });
};

/** Unison frame: three lamps on its chest, and from each a line as thick as an arm to one of its three back parts. */
export const relays = (k: Kit): void => {
  const lamps = [
    { at: [-0.95, 1.75, 1.28], to: [[-1.35, 2.75, 1.1], [-2.0, 3.35, 0.2], [-2.4, 3.05, -0.5]] },
    { at: [0, 1.95, 1.42], to: [[0, 2.75, 1.5], [0, 3.35, 0.95], [0, 3.1, 0.3]] },
    { at: [0.95, 1.75, 1.28], to: [[1.35, 2.95, 1.2], [1.35, 3.65, -0.1], [0.7, 3.2, -1.35]] },
  ] as const;
  for (const { at, to } of lamps) {
    k.along(at, [at[0], at[1], at[2] + 1], () => {
      k.lathe(
        'light',
        [
          [0.2, -0.3], [0.44, -0.26], [0.46, 0.1], [0.38, 0.16], [0.34, 0.06],
        ],
        8,
        { flat: true, ph: 0.5 },
      );
      k.lathe(
        'glow',
        [
          [0.34, 0.05], [0.2, 0.1], [0, 0.12],
        ],
        26,
      );
    });
    const [x, y, z] = at;
    k.tube('accent', [[x, y + 0.1, z - 0.1], ...to], 0.15, 0.08);
    const last = to[2];
    k.at([last[0], last[1], last[2]], 0, () => ball(k, 'light', 0.26, 16));
  }
};

/** Fold legs, one shin: two plates with a sharp crease between them, standing out behind like a folded sheet. It is no higher at the knee, or a kneel would put its corner in the floor. */
export const foldedShin = (k: Kit): void => {
  k.hull(
    'light',
    [
      [0.34, 0.1, 0.1], [0.4, 0.1, 0.02], [0.34, -2.2, 0], [0.4, -2.2, -0.06], [0.9, 0.55, -1.25],
      [0.95, 0.5, -1.2], [0.72, -1.0, -1.05],
    ],
    0.015,
    { a: 0 },
  );
  k.hull(
    'accent',
    [
      [0.9, 0.55, -1.25], [0.95, 0.52, -1.2], [0.72, -1.0, -1.05], [0.78, -1.0, -1.0],
      [0.2, -0.35, -2.2], [0.26, -0.4, -2.16], [0.42, 0.55, -1.75],
    ],
    0.012,
    { a: 0 },
  );
  k.hull(
    'glow',
    [
      [0.94, 0.52, -1.28], [0.98, 0.5, -1.22], [0.76, -1.0, -1.08], [0.8, -1.0, -1.02],
    ],
    0.004,
    { a: 0 },
  );
  k.joint([0.24, -0.05, -0.05], [0.54, -0.05, -0.05], 0.24);
};

/** Fold legs, one foot: a square sole, larger than the foot, with a corner turned up. */
export const foldedSole = (k: Kit): void => {
  k.hull('light', B(1.5, 0.12, 2.3, { y: -0.82, z: 0.35, tw: 0.96, td: 0.96 }), 0.03);
  k.hull(
    'accent',
    [
      [0.2, -0.68, 1.46], [0.74, -0.68, 0.9], [0.24, -0.62, 1.5], [0.78, -0.62, 0.94],
      [0.92, -0.05, 1.72],
    ],
    0.012,
    { a: 0 },
  );
};

/** Weightless, one foot: a long runner under it that never comes down, turned up at both ends. */
export const runner = (k: Kit): void => {
  k.hull(
    'light',
    S([
      [0.09, -1.0, -2.3], [0.09, -0.84, -2.4], [0.11, -1.12, 1.7], [0.11, -0.9, 1.7],
      [0.09, -1.2, -0.4], [0.05, -0.62, -3.1],
    ]),
    0.02,
  );
  k.hull(
    'accent',
    S([
      [0.11, -1.12, 1.6], [0.11, -0.9, 1.6], [0.07, -0.72, 2.5], [0.06, -0.5, 2.5],
      [0.02, 0.1, 2.95],
    ]),
    0.02,
    { a: 0 },
  );
  k.hull(
    'glow',
    S([
      [0.05, -1.24, -1.8], [0.05, -1.16, -1.8], [0.05, -1.24, 1.3], [0.05, -1.16, 1.3],
    ]),
    0.006,
    { a: 0 },
  );
  k.cyl('dark', [0, -0.95, 0.75], [0, -0.3, 0.55], 0.09, 0.12, 12);
  k.cyl('dark', [0, -0.95, -0.75], [0, -0.3, -0.35], 0.09, 0.12, 12);
};

/** Intake: a wide duct round the head, which can hardly be seen in it. */
export const duct = (k: Kit): void => {
  k.at([0, 0.62, 0.1], [Math.PI / 2, 0, 0], () => {
    k.lathe(
      'light',
      [
        [0.96, -0.6], [1.12, -0.46], [1.2, -0.1], [1.26, 0.62], [1.16, 0.86], [1.04, 0.8],
        [0.98, 0.3], [0.92, -0.36], [0.96, -0.6],
      ],
      32,
    );
    k.lathe(
      'accent',
      [
        [1.24, 0.2], [1.31, 0.24], [1.33, 0.5], [1.25, 0.56],
      ],
      32,
    );
    k.lathe(
      'glow',
      [
        [1.0, 0.36], [0.965, 0.3], [0.955, 0.2],
      ],
      40,
    );
  });
  k.both(() => k.hull('dark', B(0.3, 0.2, 0.7, { x: 1.05, y: -0.3 }), 0.03, { a: 0 }));
};

/** The fan in the mouth of the duct, about its own middle and turning about z. */
export const ductFan = (k: Kit): void => {
  for (let i = 0; i < 9; i++)
    k.at([0, 0, 0], [0, 0, (i / 9) * TAU], () =>
      k.hull(
        'steel',
        [
          [0.2, -0.08, 0.06], [0.2, 0.08, -0.06], [0.2, -0.06, 0.09], [0.2, 0.1, -0.03],
          [0.96, -0.2, 0.12], [0.96, 0.18, -0.12], [0.96, -0.18, 0.15], [0.96, 0.2, -0.09],
        ],
        0.01,
        { a: 0 },
      ),
    );
  k.at([0, 0, 0.05], [Math.PI / 2, 0, 0], () =>
    k.lathe(
      'accent',
      [
        [0, -0.2], [0.24, -0.2], [0.24, 0.05], [0.14, 0.3], [0, 0.42],
      ],
      20,
    ),
  );
};

/** Afterthought: a long bar across the head with an eye at each end, as a gun-layer's range finder has. */
export const rangeBar = (k: Kit): void => {
  k.cyl('dark', [0, 0.6, -0.05], [0, 1.6, -0.05], 0.16, 0.14, 16);
  k.hull('light', B(2.9, 0.26, 0.34, { y: 1.52, z: -0.05, tw: 0.94, td: 0.7 }), 0.04);
  k.hull('accent', B(0.62, 0.3, 0.5, { y: 1.5, z: -0.05, tw: 0.8, td: 0.8 }), 0.04, { a: 0 });
  k.both(() =>
    k.along([1.42, 1.65, -0.3], [1.42, 1.65, 1], () => {
      k.lathe(
        'light',
        [
          [0, 0], [0.24, 0], [0.32, 0.12], [0.32, 0.78], [0.25, 0.86], [0.22, 0.74],
        ],
        20,
      );
      k.lathe(
        'eye',
        [
          [0.23, 0.76], [0.14, 0.82], [0, 0.84],
        ],
        20,
      );
    }),
  );
};
