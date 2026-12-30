import type { Kit } from '../../kit';
import type { MachineLegs, MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';

/**
 * The Ram: a sloped prow with thrusters behind it, on two short legs. From
 * above it is an arrowhead, which is also the way it will come at you.
 */
const body: PartForm = (k) => {
  k.hull('dark', B(2.6, 1.1, 2.6, { y: -1.2, z: -0.5 }), 0.06, { a: 0 });
  // The hull rises to its haunches at the back.
  k.hull(
    'base',
    S([
      [0.7, -0.5, 2.1], [1.15, -0.9, 1.7], [1.25, 0.3, 1.1], [0.6, 0.35, 1.9], [1.75, -0.5, -0.5],
      [1.65, 0.7, -0.7], [1.15, 1.45, -1.2], [0.75, 1.6, -0.5], [1.4, -0.7, -2.0], [1.35, 0.5, -2.1],
      [0.8, 1.3, -1.9],
    ]),
    0.07,
    { b: false },
  );
  // A keel plate down its back, broad at the brow.
  k.hull(
    'plate',
    S([
      [0.72, 0.3, 1.78], [0.62, 0.62, 1.45], [0.5, 1.62, -0.35], [0.42, 1.78, -0.8], [0.34, 1.62, -1.5],
      [0.4, 0.8, 0.6], [0.4, 1.2, -1.2],
    ]),
    0.04,
    { b: false },
  );
  k.both(() => {
    // One eye each side, slanted under the brow.
    k.hull('eye', [[0.2, 0.3, 2.12], [0.66, 0.42, 1.92], [0.66, 0.24, 2.0], [0.2, 0.14, 2.18], [0.4, 0.2, 1.7]], 0.012, { a: 0 });
    k.hull(
      'accent',
      [
        [1.2, 1.36, -0.85], [1.62, 0.78, -0.6], [1.2, 1.5, -1.8], [1.56, 0.86, -1.8], [1.1, 1.1, -0.8],
        [1.1, 1.1, -1.7],
      ],
      0.04,
      { b: false },
    );
    k.at([1.72, 0.05, -1.35], [0, Math.PI / 2 + 0.2, 0], () => k.vent(0.8, 0.5, 4));
    // Two short guns beside the brow, over the blade.
    k.hull('dark', B(0.34, 0.34, 0.8, { x: 1.2, y: 0.24, z: 1.3 }), 0.03, { a: 0 });
    k.cyl('steel', [1.2, 0.42, 1.6], [1.2, 0.42, 2.3], 0.09, 0.08, 10);
    k.muzzle([1.2, 0.42, 2.34], [0, 0, 1], 0.7);
    // What pushes: a thruster each side of a fin.
    k.cyl('dark', [0.8, 0.42, -1.6], [0.8, 0.46, -2.3], 0.62, 0.66, 20);
    k.at([0.8, 0.45, -2.15], [-Math.PI / 2 + 0.06, 0, 0], () => k.nozzle(0.74, 1.15, 12));
    // The arms and rams that carry the blade.
    k.hull('dark', B(0.4, 0.6, 1.6, { x: 1.2, y: -1.5, z: 1.2 }), 0.05, { a: 0 });
    k.piston([1.5, 0.3, 0.2], [2.0, -0.7, 0.75], 0.12);
    k.tube('dark', [[1.4, 0.7, 0.2], [1.7, 0.6, 0.6], [1.6, 0.1, 1.1], [1.3, -0.4, 1.4]], 0.1, 0.12);
    blade(k);
  });
  // The ridge where its two halves meet.
  k.hull('steel', S([[0.12, -3.06, 4.0], [0.12, -2.0, 3.12], [0.1, -0.25, 2.56], [0.14, -0.3, 2.1], [0.16, -3.0, 3.3]]), 0.03, { a: 0 });
  k.hull('base', S([[0.08, 1.5, -1.2], [0.12, 1.2, -2.5], [0.05, 2.35, -2.35], [0.05, 2.1, -2.85], [0.12, 0.5, -2.5]]), 0.03, { b: false });
};

/** Half of the prow: a scoop near the ground, and a steeper plate that carries it up to the brow. */
function blade(k: Kit): void {
  k.hull(
    'plate',
    [
      [0, -3.0, 3.85], [2.7, -3.0, 1.95], [2.6, -2.0, 1.15], [0, -2.0, 2.95], [0, -3.0, 3.45],
      [2.6, -3.0, 1.6], [2.45, -2.1, 0.85], [0, -2.1, 2.6],
    ],
    0.05,
    { b: false },
  );
  k.hull(
    'plate',
    [
      [0, -1.98, 2.95], [2.6, -1.98, 1.15], [2.5, -0.25, 0.6], [0, -0.35, 2.4], [0, -1.98, 2.55],
      [2.45, -1.98, 0.8], [2.3, -0.3, 0.3], [0, -0.4, 2.0],
    ],
    0.05,
    { b: false },
  );
  // A wing swept back from its end, over the foot.
  k.hull(
    'base',
    [
      [2.5, -2.4, 1.5], [2.48, -2.3, 1.1], [2.46, -0.3, 0.62], [2.3, -0.3, 0.36], [3.05, -2.0, 0.1],
      [2.95, -0.5, -0.5], [2.9, -2.0, 0.1], [2.8, -0.5, -0.5],
    ],
    0.04,
    { b: false },
  );
  k.hull('steel', [[0.1, -3.14, 3.95], [2.76, -3.14, 2.04], [2.66, -2.9, 1.96], [0.1, -2.9, 3.86], [0.1, -3.08, 3.5], [2.6, -3.08, 1.7]], 0.03, { a: 0 });
  k.hull(
    'accent',
    [
      [1.35, -1.8, 2.06], [2.2, -1.75, 1.45], [2.15, -0.55, 1.06], [1.3, -0.55, 1.68], [1.4, -1.4, 1.6],
      [2.1, -1.4, 1.1],
    ],
    0.03,
    { a: 0 },
  );
}

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.4, 0, 0], [0.46, 0, 0], 0.52);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.3);
  // A fender over the hip.
  k.hull(
    'base',
    [
      [0.1, 0.62, 0.4], [0.62, 0.46, 0.46], [0.1, 0.62, -0.5], [0.62, 0.46, -0.56], [0.72, -0.5, 0.5],
      [0.72, -0.5, -0.56], [0.4, -length + 0.25, 0.36], [0.4, -length + 0.25, -0.4], [-0.36, -0.7, 0.46],
      [-0.36, -0.7, -0.5], [-0.3, -length + 0.3, 0.3], [-0.3, -length + 0.3, -0.3],
    ],
    0.06,
    { b: false },
  );
  k.piston([0.3, -0.4, -0.6], [0.2, -length - 0.1, -0.36], 0.09);
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.42, 0, 0], [0.46, 0, 0], 0.42);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.24);
  k.hull(
    'base',
    [
      [-0.36, 0.2, 0.46], [0.4, 0.2, 0.46], [-0.46, -0.7, 0.56], [0.5, -0.7, 0.56], [-0.3, -length + 0.2, 0.36],
      [0.34, -length + 0.2, 0.36], [-0.36, -0.1, -0.2], [0.4, -0.1, -0.2], [-0.4, -0.9, -0.4], [0.44, -0.9, -0.4],
      [-0.28, -length + 0.3, -0.24], [0.32, -length + 0.3, -0.24],
    ],
    0.05,
    { b: false },
  );
};

const foot = (k: Kit, height: number): void => {
  k.joint([-0.34, 0, 0], [0.38, 0, 0], 0.3);
  k.hull(
    'base',
    S([
      [0.34, 0.16, 0.3], [0.46, -height + 0.24, 0.8], [0.56, -height, 0.95], [0.62, -height, -0.6],
      [0.5, -height + 0.24, -0.62], [0.34, 0.1, -0.34],
    ]),
    0.05,
    { a: 0.1 },
  );
  // Two studs in front, to push off with.
  k.both(() => k.hull('steel', B(0.24, 0.3, 0.5, { x: 0.3, y: -height, z: 0.95, td: 0.5, sz: -0.12 }), 0.03, { a: 0 }));
};

const legs: MachineLegs = {
  seed: 5300,
  bones: { thigh: 1.85, shin: 2.2, knee: -1 },
  ankle: 0.66,
  stepping: { slack: 1.5, time: 0.1, height: 0.7 },
  legs: [
    { hip: [1.95, -0.3, -0.85], stand: { x: 2.2, z: -0.8, set: 0 }, toe: 0.1 },
    { hip: [-1.95, -0.3, -0.85], stand: { x: -2.2, z: -1.0, set: 1 }, toe: -0.1 },
  ],
  thigh,
  shin,
  foot,
};

export const ram: MachineModel = {
  body: { seeds: { main: 5201, sub: 5251, recoil: 5281 }, form: body },
  height: 3.7,
  legs,
};
