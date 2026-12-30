import type { Kit } from '../../kit';
import type { MachineLegs } from '../../machine';
import { B, S } from '../../shapes';

/** The legs of the Twain, which both bodies share: long, thin and bent back, on two-toed feet. */

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.26, 0, 0], [0.32, 0, 0], 0.36);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.15, 0.13, 12);
  k.hull(
    'base',
    [
      [-0.26, -0.2, 0.36], [0.34, -0.12, 0.34], [-0.28, -1.0, 0.48], [0.34, -1.0, 0.48], [-0.17, -length + 0.35, 0.24],
      [0.2, -length + 0.35, 0.24], [-0.26, -0.25, -0.32], [0.34, -0.2, -0.32], [-0.17, -length + 0.6, -0.2],
      [0.2, -length + 0.6, -0.2],
    ],
    0.05,
    { b: false },
  );
  k.hull('light', [[0.32, -0.4, 0.26], [0.42, -0.5, 0.22], [0.32, -0.4, -0.2], [0.42, -0.5, -0.16], [0.28, -1.5, 0.22], [0.37, -1.4, 0.18], [0.28, -1.5, -0.12], [0.37, -1.4, -0.1]], 0.02, { a: 0 });
  k.piston([0, -0.6, -0.38], [0, -length + 0.05, -0.24], 0.07);
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.26, 0, 0], [0.28, 0, 0], 0.28);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.12, 0.1, 12);
  k.hull('base', S([[0.23, 0.42, -0.16], [0.27, -0.6, 0.34], [0.14, -length + 0.6, 0.2], [0.18, 0.16, 0.28], [0.24, -0.7, -0.3], [0.13, -length + 0.65, -0.17]]), 0.05, { b: false });
  // A pale edge down the front, so that its steps show in the dark.
  k.hull('plate', S([[0.15, 0.2, 0.32], [0.19, -0.6, 0.4], [0.1, -length + 0.8, 0.26], [0.08, -0.5, 0.52], [0.06, -length + 1.0, 0.36]]), 0.03, { b: false });
  k.piston([0, -0.9, -0.3], [0, -length + 0.1, -0.16], 0.055);
};

/** Two broad toes and a heel. */
const foot = (k: Kit, height: number): void => {
  k.cyl('dark', [-0.22, 0, 0], [0.24, 0, 0], 0.21, 0.21, 14);
  for (const [angle, reach] of [[-0.3, 1.15], [0.3, 1.15], [Math.PI, 0.75]] as const) {
    k.at([0, 0, 0], [0, angle, 0], () => {
      k.hull('base', S([[0.15, 0.1, 0.02], [0.17, -height + 0.24, reach * 0.55], [0.15, -height + 0.08, reach], [0.13, -height, reach], [0.18, -height, 0.12], [0.15, -0.08, 0.34]]), 0.04, { a: 0 });
      k.hull('steel', B(0.24, 0.1, 0.2, { y: -height + 0.05, z: reach }), 0.03, { a: 0 });
    });
  }
};

export const twainLegs: MachineLegs = {
  seed: 7720,
  bones: { thigh: 2.65, shin: 2.95, knee: -1 },
  ankle: 0.55,
  stepping: { slack: 2.1, time: 0.12, height: 1.1 },
  legs: [
    { hip: [0.8, -0.95, 0], stand: { x: 1.15, z: 0.25, set: 0 }, toe: 0.12 },
    { hip: [-0.8, -0.95, 0], stand: { x: -1.15, z: -0.15, set: 1 }, toe: -0.12 },
  ],
  thigh,
  shin,
  foot,
};
