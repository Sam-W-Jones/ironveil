import type { Point } from '../hull';
import type { PartForm } from '../part';
import { B, oct, P, S } from '../shapes';

/** The back parts that work with a kind of arm (Phase 12). Each faces -z, and stands clear of the shoulders. */

/** Missile rack: a crate of twelve cells over each shoulder, tipped up. Every cell is a muzzle, so the stage can light those that are full. */
export const missileRack: PartForm = (k) => {
  k.hull(
    'light',
    S([
      [0.44, -0.8, 0], [0.48, 0.72, 0], [0.34, -0.7, -0.5], [0.4, 0.62, -0.62],
    ]),
    0.05,
  );
  k.hull(
    'accent',
    S([
      [0.1, -0.5, -0.5], [0.12, 0.5, -0.6], [0.08, -0.4, -0.68], [0.1, 0.62, -0.8],
    ]),
    0.02,
    { a: 0 },
  );
  // Under the spine: a dash is thrown from here.
  k.both(() =>
    k.at([0.2, -0.7, -0.4], [-Math.PI / 2 - 0.7, 0, -0.1], () => k.nozzle(0.2, 0.42, 12)),
  );
  k.both(() => {
    k.joint([0.42, 0.4, -0.4], [0.7, 0.55, -0.8], 0.24);
    k.piston([0.46, -0.5, -0.36], [0.86, 0.42, -1.3], 0.08);
    k.at([0.92, 1.4, -0.95], [-0.62, 0.1, 0], () => {
      k.hull('light', P(oct(0.7, 0.9, 0.16), -0.8, 0.66, 1), 0.04);
      k.hull('dark', P(oct(0.6, 0.8, 0.1), 0.6, 0.69, 1), 0.01, { a: 0, v: 0.5 });
      // A lid at the bottom and one at the top, open.
      for (const [y, lean] of [
        [0.93, -0.5], [-0.93, 0.5],
      ])
        k.at([0, y, 0.6], [lean, 0, 0], () =>
          k.hull('accent', B(1.2, 0.09, 0.56, { z: 0.24 }), 0.02, { a: 0.05 }),
        );
      for (const x of [-0.4, 0, 0.4])
        for (const y of [-0.6, -0.2, 0.2, 0.6]) {
          k.cyl('steel', [x, y, 0.62], [x, y, 0.8], 0.18, 0.18, 14);
          k.cyl('dark', [x, y, 0.79], [x, y, 0.81], 0.15, 0.15, 12);
          k.cyl('accent', [x, y, 0.78], [x, y, 0.98], 0.115, 0.02, 10);
          k.muzzle([x, y, 1], [0, 0, 1], 0.6);
        }
      k.hull('dark', B(0.9, 1.2, 0.12, { z: -0.84 }), 0.03, { a: 0 });
      k.at([0, 0, -0.9], [0, Math.PI, 0], () => k.vent(0.7, 0.9, 5));
      k.hull('accent', B(0.16, 1.1, 1.1, { x: 0.74, tw: 0.6, td: 0.8 }), 0.03, { a: 0.08 });
    });
  });
};

/** Capacitor bank: two stacks of plates as tall as the head, ringed with light, and a fork across the top. */
export const capacitorBank: PartForm = (k) => {
  k.hull(
    'light',
    S([
      [0.4, -0.95, 0], [0.42, 0.8, 0], [0.34, -0.85, -0.6], [0.36, 0.7, -0.66],
    ]),
    0.05,
  );
  k.hull('glow', B(0.16, 1.2, 0.06, { z: -0.68 }), 0.01, { a: 0 });
  // Under the spine: a dash is thrown from here.
  k.both(() =>
    k.at([0.2, -0.7, -0.4], [-Math.PI / 2 - 0.7, 0, -0.1], () => k.nozzle(0.2, 0.42, 12)),
  );
  k.both(() => {
    k.cyl('dark', [0.3, 0.45, -0.35], [0.9, 0.45, -0.5], 0.16);
    k.cyl('dark', [0.3, -0.5, -0.35], [0.9, -0.5, -0.5], 0.16);
    k.at([1.02, 0, -0.56], [0.06, 0, -0.1], () => {
      k.lathe(
        'dark',
        [
          [0, -1.2], [0.42, -1.2], [0.42, 1.55], [0, 1.55],
        ],
        24,
      );
      for (let i = 0; i < 6; i++) {
        const y = -1.1 + i * 0.46;
        k.lathe(
          i % 2 === 0 ? 'light' : 'accent',
          [
            [0.4, y], [0.62, y + 0.03], [0.62, y + 0.24], [0.4, y + 0.27],
          ],
          12,
          { flat: true },
        );
        if (i < 5)
          k.lathe(
            'glow',
            [
              [0.44, y + 0.3], [0.5, y + 0.37], [0.44, y + 0.44],
            ],
            28,
          );
      }
      k.lathe(
        'steel',
        [
          [0.3, 1.55], [0.26, 1.8], [0.14, 1.95], [0.14, 2.2], [0.24, 2.3], [0.2, 2.5], [0, 2.56],
        ],
        20,
      );
      k.lathe(
        'glow',
        [
          [0.15, 1.98], [0.19, 2.07], [0.15, 2.16],
        ],
        20,
      );
    });
    // The fork: a prong from each stack, leaning in over the head.
    k.hull(
      'accent',
      [
        [1.16, 1.9, -0.5], [1.34, 1.9, -0.6], [1.2, 2.2, -0.5], [0.72, 2.9, -0.36],
        [0.66, 2.8, -0.44], [1.0, 2.4, -0.62],
      ],
      0.02,
      { a: 0 },
    );
  });
};

/** Cross feed: a drum of rounds on each side, and the two belts that cross between them. */
export const crossFeed: PartForm = (k) => {
  k.hull(
    'light',
    S([
      [0.36, -0.8, 0], [0.4, 0.8, 0], [0.26, -0.7, -0.44], [0.3, 0.66, -0.5],
    ]),
    0.05,
  );
  // Under the spine: a dash is thrown from here.
  k.both(() =>
    k.at([0.2, -0.7, -0.4], [-Math.PI / 2 - 0.7, 0, -0.1], () => k.nozzle(0.2, 0.42, 12)),
  );
  k.both(() => {
    k.cyl('dark', [0.3, -0.3, -0.3], [0.9, -0.3, -0.6], 0.2);
    k.at([1.16, -0.3, -0.62], [0, 0, -Math.PI / 2], () => {
      k.lathe(
        'light',
        [
          [0, -0.46], [0.66, -0.46], [0.84, -0.34], [0.84, 0.34], [0.66, 0.46], [0, 0.46],
        ],
        12,
        { flat: true },
      );
      k.lathe(
        'accent',
        [
          [0.84, -0.14], [0.9, -0.12], [0.9, 0.12], [0.84, 0.14],
        ],
        12,
        { flat: true },
      );
      k.lathe(
        'glow',
        [
          [0.3, 0.46], [0.36, 0.5], [0.42, 0.46],
        ],
        24,
      );
      for (let i = 0; i < 6; i++)
        k.at([0, 0.44, 0], [0, (i / 6) * Math.PI * 2, 0], () =>
          k.cyl('steel', [0.56, -0.02, 0], [0.56, 0.06, 0], 0.07, 0.07, 10),
        );
    });
  });
  // Each belt goes from one drum over the other shoulder: one passes behind the other.
  for (const [side, deep] of [
    [1, -1.06], [-1, -0.84],
  ]) {
    const belt: Point[] = [
      [side * 1.1, 0.5, -0.7], [side * 0.62, 0.86, deep], [0, 1.24, deep - 0.06],
      [side * -0.8, 1.62, deep + 0.1], [side * -1.42, 1.72, -0.2], [side * -1.6, 1.3, 0.6],
    ];
    k.tube('steel', belt, 0.17, 0.13);
    k.hull('accent', B(0.36, 0.3, 0.36, { x: side * 1.1, y: 0.4, z: -0.68 }), 0.03, { a: 0 });
  }
};

/** Drone cradle: a ring held open behind the head, and the small drone that sits over it. */
export const droneCradle: PartForm = (k, sub) => {
  k.hull(
    'light',
    S([
      [0.4, -0.8, 0], [0.44, 0.7, 0], [0.32, -0.7, -0.5], [0.36, 0.6, -0.7],
    ]),
    0.05,
  );
  k.hull(
    'accent',
    S([
      [0.14, -0.6, -0.5], [0.16, 0.4, -0.66], [0.1, -0.5, -0.7], [0.12, 0.5, -0.86],
    ]),
    0.02,
    { a: 0 },
  );
  k.both(() => {
    k.joint([0.38, 0.4, -0.36], [0.62, 0.5, -0.42], 0.2);
    // The claw that carries the ring.
    k.hull(
      'light',
      [
        [0.52, 0.3, -0.26], [0.72, 0.36, -0.3], [0.54, 0.4, -0.62], [0.74, 0.46, -0.62],
        [1.16, 1.4, -0.7], [1.3, 1.42, -0.72], [1.14, 1.44, -1.0], [1.28, 1.48, -1.0],
      ],
      0.03,
    );
    k.hull(
      'accent',
      [
        [1.1, 1.4, -0.6], [1.34, 1.44, -0.6], [1.1, 1.44, -1.1], [1.34, 1.48, -1.1],
        [1.02, 2.0, -0.72], [1.08, 2.0, -0.98],
      ],
      0.02,
      { a: 0 },
    );
    k.at([0.3, -0.6, -0.42], [-Math.PI / 2 - 0.5, 0, -0.1], () => k.nozzle(0.2, 0.42, 12));
  });
  k.at([0, 1.5, -0.86], 0, () => {
    k.lathe(
      'dark',
      [
        [0.92, -0.08], [1.14, -0.08], [1.18, 0], [1.14, 0.08], [0.92, 0.08], [0.88, 0], [0.92, -0.08],
      ],
      32,
    );
    k.lathe(
      'glow',
      [
        [0.98, 0.08], [1.02, 0.13], [1.06, 0.08],
      ],
      32,
    );
  });
  sub('float', [0, 2.15, -0.86], (k) => {
    k.lathe(
      'light',
      [
        [0, -0.24], [0.34, -0.22], [0.62, -0.04], [0.62, 0.06], [0.36, 0.24], [0, 0.3],
      ],
      8,
      { flat: true },
    );
    k.lathe(
      'glow',
      [
        [0.6, -0.03], [0.67, 0.01], [0.6, 0.05],
      ],
      32,
    );
    k.along([0, 0, 0.5], [0, 0, 0.92], () => k.cyl('steel', [0, 0, 0], [0, 0.4, 0], 0.09, 0.07, 12));
    k.muzzle([0, 0, 0.96], [0, 0, 1], 0.6);
    for (let i = 0; i < 3; i++)
      k.at([0, 0, 0], [0, (i / 3) * Math.PI * 2 + Math.PI / 3, 0], () => {
        k.hull(
          'accent',
          [
            [0.5, -0.04, -0.12], [0.5, -0.04, 0.12], [0.5, 0.08, -0.1], [0.5, 0.08, 0.1],
            [1.04, 0.24, -0.05], [1.04, 0.24, 0.05], [0.98, 0.34, 0],
          ],
          0.015,
          { a: 0 },
        );
      });
  });
};
