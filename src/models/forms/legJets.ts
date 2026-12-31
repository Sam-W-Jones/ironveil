import type { Point } from '../hull';
import type { Kit } from '../kit';
import { B, S } from '../shapes';
import { circle, polar, TAU } from './machines/round';

/**
 * What holds a mech off the floor: thrusters in its hips, its calves and its
 * soles, and the feet that two kinds have in place of a boot. All are drawn
 * for the mech's left and sized by its frame.
 */

/** What a pair of legs flies on: broad bells, long needles, a ring of soft jets round a skirt, or neither. */
export type LegJets = 'bell' | 'needle' | 'skirt' | 'slip';

/** Lays a thruster of radius `r`, `len` long, from `at` the way of `way`. */
const jet = (k: Kit, at: Point, way: Point, r: number, len: number, vanes = 6): void => {
  const to: Point = [at[0] + way[0], at[1] + way[1], at[2] + way[2]];
  k.along(at, to, () => k.nozzle(r, len, vanes));
};

/** The pair at the back of the hips, `w` times the usual width apart. */
export const hipJets = (k: Kit, w: number, jets: LegJets): void => {
  if (jets === 'slip') return;
  const slim = jets !== 'bell';
  k.both(() => {
    const x = 0.5 * w;
    k.hull(
      'dark',
      [
        [x - 0.24, -0.02, -0.5], [x + 0.26, -0.02, -0.5], [x - 0.2, -0.5, -0.62],
        [x + 0.22, -0.5, -0.62], [x - 0.24, 0.1, -0.86], [x + 0.26, 0.1, -0.86],
        [x - 0.18, -0.4, -1.0], [x + 0.2, -0.4, -1.0],
      ],
      0.04,
      { a: 0 },
    );
    if (slim) jet(k, [x, -0.2, -0.82], [0.1, -0.72, -0.68], 0.21, 0.95);
    else jet(k, [x, -0.2, -0.8], [0.12, -0.74, -0.66], 0.34, 0.72, 8);
  });
};

/** Those of one calf, for a shin `L` long and `g` times as thick as usual. */
export const calfJets = (k: Kit, L: number, g: number, jets: LegJets): void => {
  switch (jets) {
    case 'bell':
      // One broad bell under a cowl, where the calf is thickest.
      jet(k, [0, -0.5 * L, -0.7 * g], [0, -0.8, -0.6], 0.42, 0.82, 8);
      k.hull(
        'base',
        S([
          [0.3, -0.34 * L, -0.62 * g], [0.5, -0.5 * L, -0.6 * g], [0.42, -0.72 * L, -0.62 * g],
          [0.26, -0.42 * L, -1.0 * g], [0.44, -0.58 * L, -1.08 * g], [0.36, -0.7 * L, -0.98 * g],
        ]),
        0.04,
      );
      k.hull(
        'accent',
        S([
          [0.1, -0.38 * L, -0.9 * g], [0.14, -0.56 * L, -1.15 * g], [0.1, -0.46 * L, -0.8 * g],
        ]),
        0.02,
        { a: 0 },
      );
      break;
    case 'needle':
      // Two long thin ones, held clear of the calf by a strap.
      k.both(() => jet(k, [0.2, -0.34 * L, -0.62], [0.03, -0.93, -0.36], 0.19, 1.5));
      k.hull('steel', B(0.78, 0.13, 0.3, { y: -0.5 * L, z: -0.86 }), 0.02, { a: 0 });
      k.hull(
        'base',
        S([
          [0.36, -0.28 * L, -0.4], [0.42, -0.42 * L, -0.5], [0.3, -0.26 * L, -0.86],
          [0.36, -0.42 * L, -0.94], [0.2, -0.24 * L, -0.5],
        ]),
        0.03,
      );
      break;
    case 'skirt':
      // Two fat hoses feed the skirt, under a collar that spreads over it.
      k.both(() =>
        k.tube(
          'dark',
          [
            [0.2, -0.3 * L, -0.5], [0.42, -0.5 * L, -0.78], [0.4, -0.74 * L, -0.66],
            [0.34, -0.96 * L, -0.4],
          ],
          0.13,
          0.07,
        ),
      );
      k.lathe('base', [
        [0.3, -0.62 * L], [0.44, -0.72 * L], [0.62, -0.92 * L], [0.56, -0.96 * L],
        [0.24, -0.9 * L],
      ], 10);
      break;
    case 'slip':
      // Nothing blows out of it. The calf ends in three long slats with gaps between.
      for (let i = 0; i < 3; i++) {
        k.at([0, 0, 0], [0, Math.PI + (i - 1) * 0.72, 0], () =>
          k.hull(
            'light',
            S([
              [0.1, -0.24 * L, 0.6], [0.16, -0.46 * L, 0.98], [0.1, -0.98 * L, 0.66],
              [0.1, -0.44 * L, 0.7], [0.04, -1.06 * L, 0.6],
            ]),
            0.025,
            { a: 0.05 },
          ),
        );
      }
      break;
  }
};

/** What is under a boot whose ankle is `h` over its sole. Its rim is flush, so it still stands flat. */
export const soleJets = (k: Kit, h: number, jets: LegJets): void => {
  const needle = jets === 'needle';
  const r = needle ? 0.2 : 0.4;
  const at: Point = [0, -h, needle ? -0.42 : 0.02];
  k.at(at, 0, () => {
    k.lathe('steel', [[r, 0.3], [r, 0.01], [r * 0.8, 0.01], [r * 0.76, 0.12]], 24);
    k.lathe('glow', [[r * 0.76, 0.12], [r * 0.3, 0.2], [0, 0.2]], 24);
  });
  k.flame(at, [0, -1, 0], r);
  if (!needle) return;
  // The heel carries a second pair, pointing a little back.
  k.both(() => jet(k, [0.2, -0.3 * h, -0.5], [0.04, -0.92, -0.39], 0.15, 0.6, 4));
};

/** The skirt some legs ride on instead of a boot: a wide lid, and soft jets all round under its rim. */
export const skirtFoot = (k: Kit, h: number): void => {
  const rim = 1.06;
  k.both(() => k.joint([0.03, 0, 0], [0.34, 0, 0], 0.27));
  k.cyl('dark', [0, 0.05, 0], [0, -0.5 * h, 0], 0.3, 0.44, 18);
  k.lathe(
    'base',
    [
      [0.3, -0.3 * h], [0.62, -0.4 * h], [rim * 0.94, -0.66 * h], [rim, -0.76 * h],
      [rim * 0.96, -0.84 * h], [rim * 0.7, -0.8 * h],
    ],
    12,
  );
  k.lathe('dark', [[rim * 0.9, -0.8 * h], [rim * 0.98, -0.99 * h], [rim * 0.78, -h], [0, -0.9 * h]], 24);
  // Louvres round the lid, so that it reads as something air goes through.
  for (let i = 0; i < 8; i++) {
    const turn = ((i + 0.5) / 8) * TAU;
    k.at([0, 0, 0], [0, turn, 0], () => {
      k.hull(
        'dark',
        [
          [-0.16, -0.36 * h, 0.52], [0.16, -0.36 * h, 0.52], [-0.24, -0.64 * h, 0.92],
          [0.24, -0.64 * h, 0.92], [-0.2, -0.56 * h, 0.94], [0.2, -0.56 * h, 0.94],
        ],
        0.02,
        { a: 0 },
      );
      if (i % 2 === 0) k.hull('steel', B(0.36, 0.05, 0.12, { y: -0.52 * h, z: 0.84 }), 0.01, { a: 0 });
    });
  }
  k.hull(
    'accent',
    [...circle(5, 0.2, -0.3 * h, 0), [0, -0.44 * h, 1.06], [0.12, -0.56 * h, 1.1], [-0.12, -0.56 * h, 1.1]],
    0.02,
    { a: 0 },
  );
  for (let i = 0; i < 4; i++) {
    const [x, , z] = polar(1, TAU / 8 + (i / 4) * TAU, 0);
    k.flame([x * rim * 0.6, -h, z * rim * 0.6], [x * 0.35, -1, z * 0.35], 0.62);
  }
};

/** A spike, and a broken ring that hangs round it and touches nothing. */
export const slipFoot = (k: Kit, h: number): void => {
  k.both(() => k.joint([0.03, 0, 0], [0.3, 0, 0], 0.25));
  k.hull(
    'dark',
    [
      ...circle(6, 0.3, 0.05), ...circle(6, 0.36, -0.34 * h), ...circle(6, 0.14, -0.86 * h),
      [0, -h, 0.04],
    ],
    0.03,
    { a: 0 },
  );
  for (let i = 0; i < 5; i++) {
    const long = i % 2 === 0 ? 0.24 : 0.34;
    k.at([0, 0, 0], [0.1, (i / 5) * TAU + 0.3, 0], () =>
      k.hull(
        'base',
        S([
          [long, -0.42 * h, 0.72], [long * 1.1, -0.42 * h, 0.96], [long * 0.9, -0.78 * h, 0.66],
          [long, -0.72 * h, 0.9], [long * 0.4, -0.94 * h, 0.8],
        ]),
        0.03,
        { a: 0.1 },
      ),
    );
  }
  k.flame([0, -h, 0.04], [0, -1, 0], 0.3);
};
