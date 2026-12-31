import type { Kit } from '../kit';
import type { PartForm } from '../part';
import type { Role } from '../roles';
import type { Turned } from '../round';
import { B, S } from '../shapes';

const TAU = Math.PI * 2;

/** The strange arms. Each is held at the origin and points along +z, but for the Sinkhole, which stands on a shoulder. */

/** A ball of radius `r`, about the kit's own origin. */
export const ball = (k: Kit, role: Role, r: number, sides = 24): void => {
  const outline: Turned[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI;
    outline.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]);
  }
  k.lathe(role, outline, sides);
};

/** A hoop of radius `r` lying flat about the kit's origin, `w` thick. */
export const hoop = (k: Kit, role: Role, r: number, w: number, sides = 44): void =>
  k.lathe(
    role,
    [
      [r - w, -w * 0.7], [r + w * 0.4, -w], [r + w, 0], [r + w * 0.4, w], [r - w, w * 0.7],
      [r - w, -w * 0.7],
    ],
    sides,
  );

/** Orrery: no barrel, but a hoop held flat in a yoke, with weights going round in it. */
export const orrery: PartForm = (k, sub) => {
  k.cyl('dark', [0, 0, -0.7], [0, 0, 0.7], 0.12, 0.12, 14);
  k.hull('dark', B(0.2, 0.5, 0.26, { y: -0.5, z: -0.05 }), 0.03, { a: 0 });
  k.hull(
    'light',
    S([
      [0.2, -0.2, -0.9], [0.26, 0.28, -0.9], [0.24, 0.34, 0.3], [0.16, -0.2, 0.5],
      [0.12, 0.42, -0.4],
    ]),
    0.04,
  );
  // The yoke: two arms out to the hoop, as a globe is held.
  k.both(() => {
    k.hull(
      'accent',
      [
        [0.12, -0.08, 0.2], [0.12, 0.2, 0.2], [0.3, -0.06, 0.2], [0.3, 0.18, 0.2],
        [1.0, -0.02, 1.0], [1.0, 0.14, 1.0], [1.18, -0.02, 0.9], [1.18, 0.14, 0.9],
      ],
      0.025,
      { a: 0.05 },
    );
    k.hull(
      'accent',
      [
        [1.0, -0.02, 0.92], [1.0, 0.14, 0.92], [1.18, -0.02, 0.86], [1.18, 0.14, 0.86],
        [1.5, 0, 2.05], [1.5, 0.12, 2.05], [1.64, 0, 2.05], [1.64, 0.12, 2.05],
      ],
      0.02,
      { a: 0.05 },
    );
    k.joint([1.42, 0.06, 2.05], [1.74, 0.06, 2.05], 0.16);
  });
  k.at([0, 0.06, 2.05], 0, () => {
    hoop(k, 'light', 1.4, 0.1);
    hoop(k, 'glow', 1.27, 0.025);
    ball(k, 'glow', 0.24);
    k.cyl('dark', [0, -0.5, 0], [0, 0.5, 0], 0.07);
  });
  sub('spin', [0, 0.06, 2.05], (k) => {
    for (const [reach, size, turn] of [
      [0.72, 0.17, 0], [1.02, 0.12, 2.3], [0.88, 0.22, 4.2],
    ] as const)
      k.at([0, 0, 0], [0, turn, 0], () => {
        k.cyl('steel', [0, 0.06, 0], [0, 0.06, reach], 0.028, 0.028, 8);
        k.at([0, 0.06, reach], 0, () => ball(k, 'steel', size, 18));
      });
  });
  k.muzzle([0, 0.06, 3.5]);
};

/** Homecoming: a wide mouth with its claws turned in, that shots go into and not out of. */
export const homecoming: PartForm = (k) => {
  k.hull('dark', B(0.22, 0.5, 0.28, { y: -0.5, z: -0.05 }), 0.03, { a: 0 });
  k.hull(
    'light',
    S([
      [0.24, -0.22, -0.9], [0.3, 0.34, -0.9], [0.3, 0.4, 0.7], [0.24, -0.26, 0.8],
      [0.16, 0.5, -0.2],
    ]),
    0.05,
  );
  // The magazine behind, which fills.
  k.at([0, 0.08, -1.3], [Math.PI / 2, 0, 0], () => {
    k.lathe(
      'light',
      [
        [0, -0.5], [0.42, -0.5], [0.5, -0.4], [0.5, 0.3], [0.42, 0.42], [0, 0.42],
      ],
      10,
      { flat: true },
    );
    k.lathe(
      'glow',
      [
        [0.5, -0.12], [0.535, -0.08], [0.535, 0.08], [0.5, 0.12],
      ],
      30,
    );
  });
  k.along([0, 0.08, 0.7], [0, 0.08, 2], () => {
    k.lathe(
      'dark',
      [
        [0.26, 0], [0.34, 0.1], [0.34, 0.42], [0.26, 0.5],
      ],
      24,
    );
    // The horn, flat-sided like the rest of its plates, and lit deep inside.
    k.lathe(
      'light',
      [
        [0.24, 0.45], [0.36, 0.62], [0.62, 1.1], [0.98, 1.5], [1.06, 1.72], [0.96, 1.74],
        [0.86, 1.54], [0.52, 1.16], [0.24, 0.72],
      ],
      8,
      { flat: true, ph: 0.5 },
    );
    k.lathe(
      'glow',
      [
        [0.42, 1.08], [0.2, 0.84], [0, 0.8],
      ],
      24,
    );
    for (let i = 0; i < 4; i++)
      k.at([0, 0, 0], [0, (i / 4) * TAU + TAU / 8, 0], () =>
        k.hull(
          'accent',
          [
            [0.8, 1.2, -0.13], [0.8, 1.2, 0.13], [1.16, 1.5, -0.13], [1.16, 1.5, 0.13],
            [1.2, 2.3, -0.08], [1.2, 2.3, 0.08], [1.02, 2.2, -0.08], [1.02, 2.2, 0.08],
            [0.48, 2.86, 0],
          ],
          0.025,
          { a: 0.08 },
        ),
      );
  });
  k.muzzle([0, 0.08, 2.9]);
};

/** Sinkhole: an open bowl on the shoulder, tipped forward, with a dark ball that hangs over it. */
export const sinkhole: PartForm = (k, sub) => {
  k.hull('dark', B(0.9, 0.22, 0.9, { y: 0, tw: 0.85, td: 0.85 }), 0.04, { a: 0 });
  k.both(() =>
    k.hull(
      'accent',
      [
        [0.3, 0.16, 0.3], [0.3, 0.16, -0.3], [0.48, 0.2, 0.26], [0.48, 0.2, -0.26],
        [0.62, 0.86, 0.12], [0.62, 0.86, -0.16], [0.46, 0.86, 0.12], [0.46, 0.86, -0.16],
      ],
      0.03,
      { a: 0 },
    ),
  );
  sub('aim', [0, 0.72, 0], (k) => {
    k.at([0, 0, 0], [0.42, 0, 0], () => {
      k.lathe(
        'light',
        [
          [0, -0.2], [0.34, -0.18], [0.5, 0.0], [1.0, 0.5], [1.18, 0.74], [1.08, 0.78],
          [0.9, 0.56], [0.42, 0.12], [0, 0.06],
        ],
        12,
        { flat: true },
      );
      hoop(k, 'accent', 1.13, 0.07);
      // Grooves that wind in to the middle, as water goes.
      for (let i = 0; i < 6; i++)
        k.at([0, 0, 0], [0, (i / 6) * TAU, 0], () =>
          k.hull(
            'glow',
            [
              [0.98, 0.7, 0], [0.92, 0.68, 0.1], [0.66, 0.4, 0.34], [0.6, 0.34, 0.26],
              [0.3, 0.16, 0.36], [0.3, 0.12, 0.28],
            ],
            0.004,
            { a: 0 },
          ),
        );
      k.at([0, 1.02, 0], 0, () => {
        ball(k, 'dark', 0.46);
        hoop(k, 'glow', 0.5, 0.02);
      });
      k.muzzle([0, 1.3, 0.2], [0, 0.5, 1]);
    });
  });
};

/** The hand itself, a wrist at the origin and its fingers along +z, palm down. */
export const hand = (k: Kit): void => {
  k.cyl('dark', [0, 0, -0.5], [0, 0, -0.05], 0.3, 0.34, 18);
  k.along([0, 0, -0.62], [0, 0, 0], () =>
    k.lathe(
      'glow',
      [
        [0.3, 0], [0.18, 0.02], [0, 0.03],
      ],
      24,
    ),
  );
  k.hull(
    'light',
    [
      [-0.42, -0.14, -0.1], [0.42, -0.14, -0.1], [-0.4, 0.2, -0.1], [0.4, 0.2, -0.1],
      [-0.62, -0.12, 0.95], [0.62, -0.12, 0.95], [-0.58, 0.16, 0.95], [0.58, 0.16, 0.95],
      [0, 0.32, 0.45],
    ],
    0.05,
  );
  k.hull('accent', B(0.7, 0.1, 0.5, { y: 0.2, z: 0.5, tw: 0.7, td: 0.7 }), 0.03, { a: 0 });
  // Four fingers, all of them the same.
  for (let i = 0; i < 4; i++) {
    const x = -0.48 + i * 0.32;
    k.at([x, 0.02, 0.98], [0.1, (i - 1.5) * 0.1, 0], () => finger(k));
  }
  k.at([0.56, -0.02, 0.2], [0.1, 0.95, 0], () => finger(k));
};

/** One finger of three joints, bent a little down, from the origin along +z. */
function finger(k: Kit): void {
  k.joint([-0.13, 0, 0], [0.13, 0, 0], 0.12);
  k.hull('light', B(0.22, 0.2, 0.5, { z: 0.32, tw: 0.8 }), 0.03);
  k.at([0, 0, 0.62], [0.38, 0, 0], () => {
    k.joint([-0.12, 0, 0], [0.12, 0, 0], 0.1);
    k.hull('light', B(0.2, 0.18, 0.4, { z: 0.27, tw: 0.8 }), 0.03);
    k.at([0, 0, 0.5], [0.4, 0, 0], () => {
      k.joint([-0.1, 0, 0], [0.1, 0, 0], 0.085);
      k.hull(
        'accent',
        S([
          [0.08, -0.08, 0.04], [0.08, 0.08, 0.04], [0.05, -0.06, 0.4], [0.05, 0.04, 0.36],
          [0, -0.05, 0.56],
        ]),
        0.02,
        { a: 0 },
      );
    });
  });
}

/** Borrowed hand: a cuff with nothing in it, and a hand that hangs in the air before it. */
export const borrowedHand: PartForm = (k, sub) => {
  k.cyl('dark', [0, 0, -0.6], [0, 0, 0.3], 0.12, 0.12, 14);
  k.along([0, 0, 0.1], [0, 0, 1], () => {
    k.lathe(
      'light',
      [
        [0.2, 0], [0.42, 0.06], [0.5, 0.2], [0.56, 0.62], [0.48, 0.64], [0.4, 0.3], [0.2, 0.2],
      ],
      8,
      { flat: true, ph: 0.5 },
    );
    k.lathe(
      'glow',
      [
        [0.4, 0.34], [0.3, 0.26], [0, 0.24],
      ],
      24,
    );
  });
  for (const a of [0.4, 1.9, 3.6, 5.1])
    k.at([0, 0, 0.6], [0, 0, a], () =>
      k.tube(
        'dark',
        [
          [0, 0.26, -0.2], [0, 0.28, 0.1], [0.06, 0.2, 0.3],
        ],
        0.035,
      ),
    );
  k.hull('accent', B(0.3, 0.2, 0.4, { y: 0.36, z: 0.4, tw: 0.6, td: 0.6 }), 0.03, { a: 0 });
  sub('float', [0, 0, 1.7], hand);
  k.muzzle([0, 0, 3.6]);
};
