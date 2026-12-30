import type { Kit } from '../../kit';
import type { MachineLegs, MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';

/**
 * The Lancer: one long gun carried on two long legs, with a lens on top as
 * large as its body. Nearly all of what you see from above is the gun, which
 * points at what it is about to shoot.
 */
const body: PartForm = (k, sub) => {
  k.hull('dark', B(1.3, 0.6, 0.8, { y: -1.15, tw: 0.7 }), 0.05, { a: 0 });
  k.cyl('steel', [0, -0.6, 0], [0, -0.4, 0], 0.42, 0.42, 20);
  // A narrow body, split by the gun that runs through it.
  k.both(() =>
    k.hull(
      'base',
      [
        [0.26, -0.45, 0.6], [0.5, -0.3, 0.5], [0.62, 0.6, 0.62], [0.3, 0.7, 0.85], [0.6, 1.05, 0.1],
        [0.3, 1.2, 0.2], [0.55, 0.9, -0.8], [0.28, 1.0, -0.9], [0.5, -0.35, -0.7], [0.26, -0.5, -0.7],
      ],
      0.05,
    ),
  );
  k.hull('dark', B(0.6, 0.5, 1.3, { y: -0.45, z: -0.05 }), 0.04, { a: 0 });
  // The lens.
  k.hull('dark', B(0.5, 0.5, 0.6, { y: 0.95, z: -0.1 }), 0.05, { a: 0 });
  k.along([0, 1.5, -0.35], [0, 2.05, 0.55], () => {
    k.lathe('base', [[0, 0], [0.42, 0], [0.62, 0.24], [0.62, 0.86], [0.56, 0.95]], 8, { flat: true, ph: 0.5 });
    k.lathe('steel', [[0.56, 0.95], [0.5, 1.0], [0.46, 0.92]], 24);
    // Lit only in the middle: the rest of the glass fills with light as it charges.
    k.lathe('glow', [[0.46, 0.92], [0.28, 1.0]], 24);
    k.lathe('eye', [[0.28, 1.0], [0.18, 1.05], [0, 1.08]], 18);
  });
  k.hull('accent', S([[0.08, 2.1, -0.2], [0.1, 1.9, 0.3], [0.05, 2.5, -0.5], [0.05, 2.3, -0.75], [0.1, 1.75, -0.5]]), 0.02, { a: 0 });
  k.both(() => {
    // Radiator vanes swept back, one over the other.
    for (const [y, reach] of [[0.75, 1.9], [0.25, 1.5]] as const) {
      k.hull(
        'light',
        [
          [0.45, y, -0.5], [0.5, y + 0.24, -0.4], [0.95, y + 0.5, -reach], [0.85, y + 0.4, -reach - 0.45],
          [0.42, y, -0.95], [0.9, y + 0.34, -reach + 0.1],
        ],
        0.02,
        { a: 0.1 },
      );
    }
    k.tube('dark', [[0.5, 0.3, 0.4], [0.8, 0.1, 0.5], [0.75, -0.5, 0.35], [0.5, -0.8, 0.2]], 0.06, 0.05);
  });
  sub('aim', [0, 0.35, 0], cradle);
  sub.recoil(barrel);
};

const cradle = (k: Kit): void => {
  k.joint([-0.7, 0, 0], [0.7, 0, 0], 0.26);
  k.hull('dark', S([[0.2, -0.24, -0.9], [0.2, 0.24, -0.9], [0.22, -0.26, 1.5], [0.22, 0.22, 1.5]]), 0.04, { a: 0 });
  // The weight at the back that balances it.
  k.hull('base', S([[0.3, -0.36, -1.0], [0.3, 0.3, -1.0], [0.22, -0.3, -1.9], [0.24, 0.22, -2.0]]), 0.05, { b: false });
  k.piston([0, -0.36, 0.2], [0, -0.34, 1.7], 0.07);
};

/** The gun itself: two rails round a barrel, longer than the machine is wide. */
const barrel = (k: Kit): void => {
  k.cyl('steel', [0, 0, 0.6], [0, 0, 5.1], 0.13, 0.11, 14);
  k.both(() =>
    k.hull(
      'light',
      [
        [0.15, -0.2, 1.2], [0.3, -0.12, 1.2], [0.15, 0.24, 1.2], [0.3, 0.16, 1.2], [0.13, -0.12, 4.4],
        [0.2, -0.06, 4.3], [0.13, 0.14, 4.5], [0.2, 0.1, 4.4],
      ],
      0.03,
    ),
  );
  k.hull('base', S([[0.34, -0.3, 1.0], [0.34, 0.34, 1.0], [0.3, -0.26, 1.7], [0.28, 0.36, 1.9], [0.16, 0.46, 1.2]]), 0.04, { b: false });
  for (const z of [2.5, 3.4]) k.hull('accent', S([[0.27, -0.2, z], [0.27, 0.22, z], [0.24, -0.18, z + 0.34], [0.24, 0.2, z + 0.34]]), 0.03, { a: 0 });
  k.cyl('dark', [0, 0, 4.7], [0, 0, 5.35], 0.24, 0.27, 8, { flat: true, ph: 0.5 });
  k.cyl('glow', [0, 0, 5.34], [0, 0, 5.38], 0.13, 0.13, 12);
  k.muzzle([0, 0, 5.42], [0, 0, 1], 1.4);
};

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.22, 0, 0], [0.28, 0, 0], 0.3);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.13, 0.11, 12);
  k.hull(
    'base',
    [
      [-0.18, -0.15, 0.26], [0.24, -0.1, 0.26], [-0.2, -1.0, 0.34], [0.24, -1.0, 0.34], [-0.12, -length + 0.4, 0.16],
      [0.14, -length + 0.4, 0.16], [-0.18, -0.2, -0.24], [0.24, -0.15, -0.24], [-0.12, -length + 0.6, -0.14],
      [0.14, -length + 0.6, -0.14],
    ],
    0.04,
    { b: false },
  );
  k.piston([0, -0.5, -0.32], [0, -length, -0.2], 0.05);
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.22, 0, 0], [0.24, 0, 0], 0.24);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.1, 0.09, 12);
  k.hull(
    'base',
    S([
      [0.17, 0.3, -0.1], [0.2, -0.5, 0.26], [0.1, -length + 0.7, 0.14], [0.14, 0.1, 0.2], [0.18, -0.6, -0.2],
      [0.09, -length + 0.8, -0.12],
    ]),
    0.04,
    { b: false },
  );
  k.piston([0, -0.9, -0.24], [0, -length + 0.1, -0.12], 0.04);
};

/** Three long toes, for something that has to stand very still. */
const foot = (k: Kit, height: number): void => {
  k.joint([-0.16, 0, 0], [0.18, 0, 0], 0.16);
  for (const angle of [-0.45, 0.45, Math.PI]) {
    k.at([0, 0, 0], [0, angle, 0], () =>
      k.hull('base', S([[0.12, 0.08, 0.02], [0.13, -height + 0.14, 0.7], [0.07, -height, angle > 3 ? 0.7 : 1.15], [0.15, -height, 0.1], [0.12, -0.1, 0.3]]), 0.025, { a: 0 }),
    );
  }
};

const legs: MachineLegs = {
  seed: 5700,
  bones: { thigh: 2.95, shin: 3.25, knee: -1 },
  ankle: 0.5,
  stepping: { slack: 1.8, time: 0.13, height: 1 },
  legs: [
    { hip: [0.72, -0.9, 0], stand: { x: 1.05, z: 0.2, set: 0 }, toe: 0.14 },
    { hip: [-0.72, -0.9, 0], stand: { x: -1.05, z: -0.1, set: 1 }, toe: -0.14 },
  ],
  thigh,
  shin,
  foot,
};

export const lancer: MachineModel = {
  body: { seeds: { main: 5601, sub: 5651, recoil: 5681 }, form: body },
  height: 6.3,
  legs,
};
