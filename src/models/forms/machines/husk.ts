import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';

/**
 * The Husk: a stripped cargo frame with a gun bolted under its chin. It is
 * squat and lopsided, with one plated shoulder, so that nobody takes it for
 * a mech even at sixty pixels.
 */
const body: PartForm = (k, sub) => {
  k.hull('dark', B(1.5, 0.8, 1.4, { y: -0.45 }), 0.05, { a: 0 });
  k.cyl('steel', [0, 0.3, 0], [0, 0.46, 0], 0.7, 0.7, 24);
  // The hull: a blunt wedge, high at the back.
  k.hull(
    'base',
    S([
      [0.5, 0.45, 1.35], [0.62, 1.02, 1.62], [1.02, 0.5, 0.7], [1.22, 1.15, 0.7], [0.8, 1.55, 1.05],
      [1.05, 0.5, -1.05], [1.25, 1.3, -1.05], [0.9, 1.95, -0.7], [0.72, 1.95, 0.2], [0.7, 0.6, -1.35],
      [0.75, 1.7, -1.4],
    ]),
    0.06,
  );
  k.hull(
    'plate',
    S([
      [0.4, 1.12, 1.66], [0.6, 1.56, 1.2], [0.62, 1.98, 0.3], [0.5, 2.06, -0.5], [0.4, 1.0, 1.4],
      [0.6, 1.9, -0.6], [0.55, 1.4, 1.0],
    ]),
    0.04,
  );
  // Its one eye: a slit across the brow.
  k.hull('eye', S([[0.08, 1.2, 1.76], [0.46, 1.26, 1.66], [0.46, 1.36, 1.56], [0.08, 1.33, 1.68], [0.3, 1.25, 1.4]]), 0.012, { a: 0 });
  // A slab of plate over the left shoulder only, and a bare frame on the right.
  k.hull('base', [
    [1.15, 2.25, 0.75], [1.85, 1.75, 0.65], [1.9, 0.85, 0.6], [1.35, 0.75, 0.7], [1.15, 2.25, -0.75],
    [1.85, 1.8, -0.85], [1.9, 0.9, -0.75], [1.3, 0.75, -0.8],
  ], 0.06);
  k.hull('accent', B(0.12, 0.7, 0.9, { x: 1.94, y: 0.98, z: -0.05 }), 0.03, { a: 0.1 });
  for (const z of [-0.7, 0, 0.7]) {
    k.hull('steel', B(0.42, 0.12, 0.14, { x: -1.42, y: 1.02, z }), 0.02, { a: 0 });
  }
  k.hull('dark', B(0.12, 0.62, 1.7, { x: -1.6, y: 0.78, z: 0 }), 0.03, { a: 0 });
  // Two exhausts of different lengths, and a mast.
  k.cyl('dark', [0.45, 1.5, -1.2], [0.62, 2.7, -1.62], 0.17, 0.15, 14);
  k.cyl('dark', [-0.4, 1.5, -1.2], [-0.5, 2.2, -1.5], 0.17, 0.15, 14);
  k.cyl('steel', [-0.7, 1.9, -0.5], [-0.86, 3.3, -0.7], 0.035, 0.02, 8);
  k.tube('dark', [[-1.1, 0.7, 0.9], [-1.4, 0.4, 0.7], [-1.1, 0.1, 0.4], [-0.6, 0, 0.3]], 0.09);
  k.at([0, 1.15, -1.42], [0, Math.PI, 0], () => k.vent(0.8, 0.5, 5));
  // The gun hangs under the chin.
  sub('aim', [0, 0.35, 1.0], gun);
};

const gun = (k: Kit): void => {
  k.joint([-0.34, 0, 0], [0.34, 0, 0], 0.26);
  k.hull('dark', B(0.46, 0.44, 1.1, { y: -0.22, z: 0.35, tw: 0.8 }), 0.04, { a: 0 });
  k.cyl('steel', [0, 0.02, 0.8], [0, 0.02, 1.75], 0.12, 0.1, 14);
  k.cyl('dark', [0, 0.02, 1.6], [0, 0.02, 1.95], 0.17, 0.17, 14);
  k.muzzle([0, 0.02, 1.98]);
};

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.28, 0, 0], [0.34, 0, 0], 0.36);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.18);
  k.hull(
    'base',
    [
      [-0.26, -0.1, 0.36], [0.32, -0.05, 0.36], [-0.24, -length + 0.3, 0.24], [0.28, -length + 0.3, 0.24],
      [-0.26, -0.15, -0.34], [0.32, -0.1, -0.34], [-0.2, -length + 0.4, -0.22], [0.24, -length + 0.4, -0.22],
      [0.42, -0.9, 0.05],
    ],
    0.05,
  );
  k.piston([0.02, -0.4, -0.42], [0, -length, -0.28], 0.06);
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.3, 0, 0], [0.32, 0, 0], 0.3);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.15);
  k.hull(
    'base',
    [
      [-0.24, 0.24, 0.3], [0.26, 0.24, 0.3], [-0.3, -0.7, 0.36], [0.32, -0.7, 0.36], [-0.14, -length + 0.25, 0.2],
      [0.16, -length + 0.25, 0.2], [-0.2, 0.1, 0.02], [0.22, 0.1, 0.02], [-0.24, -0.8, -0.18], [0.26, -0.8, -0.18],
    ],
    0.04,
  );
};

const foot = (k: Kit, height: number): void => {
  k.joint([-0.2, 0, 0], [0.22, 0, 0], 0.2);
  k.hull(
    'base',
    S([
      [0.22, 0.1, 0.22], [0.3, -height + 0.12, 0.95], [0.4, -height, 1.0], [0.4, -height, -0.55],
      [0.3, -height + 0.14, -0.5], [0.22, 0.06, -0.24],
    ]),
    0.04,
    { a: 0.1 },
  );
};

export const husk: MachineModel = {
  body: { seeds: { main: 4101, sub: 4151, recoil: 4181 }, form: body },
  height: 4.7,
  legs: {
    seed: 4200,
    bones: { thigh: 2.35, shin: 2.75, knee: -1 },
    ankle: 0.5,
    stepping: { slack: 1.5, time: 0.17, height: 0.8 },
    legs: [
      { hip: [0.95, -0.1, 0], stand: { x: 1.35, z: 0.15, set: 0 } },
      { hip: [-0.95, -0.1, 0], stand: { x: -1.35, z: -0.05, set: 1 } },
    ],
    thigh,
    shin,
    foot,
  },
};
