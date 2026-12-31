import type { Kit } from '../kit';
import { B, oct, P, S } from '../shapes';
import { circle, TAU } from './machines/round';

/**
 * What the scripted scenes bring with them: a drop pod, and pieces of a
 * roof. Lengths are in the mechs' units. The pod stands on the floor at
 * height 0, and its four sides are one shape, drawn facing +z.
 */

/** How far a pod's sides stand from its middle, at the foot and at the top, and how high they reach. */
export const POD = { foot: 4.5, top: 3.7, low: 1.7, high: 13.2 } as const;

/** How far out a pod's side is, at a height. */
const outAt = (y: number): number =>
  POD.foot + ((POD.top - POD.foot) * (y - POD.low)) / (POD.high - POD.low);

/** What is left when the sides are off: the foot it strikes with, four posts, and a cap with the rockets that slow it. */
export const podFrame = (k: Kit): void => {
  // The foot: a thick dished shield that takes the blow, and the deck on it.
  k.lathe('dark', [[0.4, 0], [3.6, 0.12], [4.9, 0.7], [5.1, 1.15], [4.8, 1.4]], 8, { flat: true, ph: 0.5 });
  k.hull('base', [...circle(8, 5.05, 1.0, TAU / 16), ...circle(8, 4.75, 1.62, TAU / 16)], 0.07);
  k.cyl('steel', [0, 1.55, 0], [0, 1.72, 0], 3.4, 3.3, 32);
  for (let i = 0; i < 4; i++) {
    k.at([0, 0, 0], [0, (i * TAU) / 4 + TAU / 8, 0], () => {
      // A post at each corner, with the bolts that let the sides go.
      k.hull('dark', [...B(0.9, 0.3, 0.8, { y: 1.4, z: 5.05 }), ...B(0.7, 0.3, 0.6, { y: 13.4, z: 3.9 })], 0.06, { a: 0.3 });
      for (const y of [3.4, 7.4, 11.4]) {
        const z = 5.2 - (y - 1.4) * 0.094;
        k.hull('steel', B(1.15, 0.5, 0.42, { y, z }), 0.05, { a: 0 });
      }
      // A shoe under it, driven up into the foot.
      k.piston([0, 1.2, 5.0], [0, 0.35, 5.9], 0.2);
      k.hull('base', B(1.7, 0.42, 1.5, { y: 0.02, z: 5.9, tw: 0.7, td: 0.7 }), 0.06);
    });
  }
  // The cap, with a rocket over each side, blowing down past it.
  k.hull('base', [...circle(8, 4.5, 13.3, TAU / 16), ...circle(8, 3.6, 14.6, TAU / 16)], 0.08);
  k.hull('dark', [...circle(8, 3.0, 14.5, TAU / 16), ...circle(8, 1.9, 15.4, TAU / 16)], 0.06);
  k.cyl('steel', [0, 15.3, 0], [0, 15.9, 0], 1.0, 0.8, 24);
  for (let i = 0; i < 4; i++) {
    k.at([0, 0, 0], [0, (i * TAU) / 4, 0], () => {
      k.hull('light', B(2.3, 1.1, 1.0, { y: 13.7, z: 4.1, tw: 0.8 }), 0.06);
      k.both(() => k.at([0.62, 13.9, 4.55], [2.72, 0, 0], () => k.nozzle(0.42, 0.95, 10)));
    });
  }
};

/** One of its sides, drawn standing where it is fitted: facing +z, and leaning in as the pod does. */
export const podSide = (k: Kit): void => {
  const { low, high } = POD;
  const [wide, narrow] = [outAt(low) * 0.76, outAt(high) * 0.76];
  const plates = k.hull(
    'base',
    [
      ...B(wide * 2, 0.01, 0.42, { y: low, z: outAt(low) }),
      ...B(narrow * 2, 0.01, 0.42, { y: high, z: outAt(high) }),
    ],
    0.09,
    { plain: true },
  );
  // Ribs, a thick lower plate and a grab rail: what a crane needs of it.
  for (const x of [-1, 1]) {
    k.hull(
      'light',
      [
        ...B(0.42, 0.01, 0.3, { x: x * wide * 0.72, y: low + 0.6, z: outAt(low) + 0.3 }),
        ...B(0.36, 0.01, 0.3, { x: x * narrow * 0.72, y: high - 0.7, z: outAt(high) + 0.3 }),
      ],
      0.05,
      { a: 0 },
    );
  }
  k.hull('light', B(wide * 1.5, 2.1, 0.34, { y: low + 0.35, z: outAt(low + 1) + 0.26, tw: 0.92 }), 0.07);
  k.hull('accent', B(wide * 1.18, 0.34, 0.2, { y: low + 2.75, z: outAt(low + 2.9) + 0.28 }), 0.03, { a: 0 });
  k.at([0, 10.9, outAt(10.9) + 0.24], [-0.07, 0, 0], () => k.vent(narrow * 0.86, 1.5, 6));
  k.hull('dark', P(oct(1.5, 1.1, 0.3), outAt(5.3) - 0.5, outAt(5.3) - 0.2), 0.03, { a: 0 });
  k.decal(plates, [0, 0, 1], 'DP-06', 3.6, 1.8, { y: 0.9 });
  k.decal(plates, [0, 0, 1], 'STAND CLEAR|OF ALL SIDES', 2.6, 1.3, { y: -1.2 });
};

/** Pieces of a roof: slabs with their steel sticking out, a length of beam, and a torn sheet. Each is drawn about its middle. */
export const ROOF_PIECES: readonly ((k: Kit) => void)[] = [
  (k) => {
    k.hull('base', S([[1.7, -0.32, 1.1], [1.9, 0.3, 0.7], [1.1, -0.36, -1.3], [1.3, 0.34, -1.1], [0.4, 0.36, 1.5], [0.5, -0.3, 1.3]]), 0.05, { b: false });
    for (const [x, z] of [[-1.2, 1.1], [-0.4, 1.4], [0.5, 1.35]] as const) {
      k.cyl('steel', [x, 0, z - 0.5], [x * 1.2, 0.1 + x * 0.12, z + 0.75], 0.055, 0.045, 7);
    }
  },
  (k) => {
    k.hull('base', [[-1.4, -0.3, -0.8], [0.9, -0.34, -1.1], [1.6, -0.3, 0.3], [0.1, -0.32, 1.2], [-1.2, 0.32, -0.6], [1.0, 0.3, -0.9], [1.3, 0.34, 0.4], [-0.2, 0.3, 0.9]], 0.05, { b: false });
    k.cyl('steel', [1.2, 0.05, 0.2], [2.5, 0.35, 0.5], 0.055, 0.045, 7);
    k.cyl('steel', [1.1, -0.05, -0.5], [2.2, 0.0, -0.8], 0.055, 0.045, 7);
  },
  (k) => {
    k.hull('dark', B(5.4, 0.12, 0.95, { y: 0.4 }), 0.02, { a: 0 });
    k.hull('dark', B(5.4, 0.12, 0.95, { y: -0.52 }), 0.02, { a: 0 });
    k.hull('base', B(5.4, 0.86, 0.13, { y: -0.42 }), 0.02, { a: 0 });
    for (const x of [-1.7, 0, 1.7]) k.hull('dark', B(0.12, 0.84, 0.8, { x, y: -0.42 }), 0.02, { a: 0 });
  },
  (k) => {
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * 0.44;
      const cut = 1.9 - Math.abs(i - 2) * 0.22;
      k.at([0, i % 2 ? 0.07 : -0.07, z], [i % 2 ? 0.5 : -0.5, 0, 0.03 * i], () =>
        k.hull('light', B(cut * 2, 0.05, 0.5), 0.015, { a: 0 }),
      );
    }
  },
  (k) => {
    k.hull('base', [[-0.8, -0.4, -0.5], [0.7, -0.45, -0.6], [0.8, -0.4, 0.6], [-0.5, -0.42, 0.8], [-0.6, 0.42, -0.4], [0.5, 0.46, -0.3], [0.4, 0.4, 0.5]], 0.05, { b: false });
  },
];
