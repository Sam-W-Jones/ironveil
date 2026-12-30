import type { Kit } from '../../kit';
import type { MachineLeg, MachineLegs, MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';

/**
 * The Minelayer: a long crawler on six thin legs, with six mines in two rows
 * on its back and a hatch behind that they leave by. From above, the rows of
 * round mines are what tell it apart.
 */
const body: PartForm = (k) => {
  k.hull('dark', B(1.3, 0.7, 4.0, { y: -0.75, z: -0.2 }), 0.06, { a: 0 });
  k.hull(
    'base',
    S([
      [0.55, -0.35, 1.9], [0.98, -0.25, 1.3], [0.7, 0.3, 1.85], [1.08, 0.35, 1.2], [1.16, -0.3, -1.7],
      [1.12, 0.4, -1.8], [0.8, -0.4, -2.1], [0.8, 0.4, -2.1],
    ]),
    0.06,
    { b: false },
  );
  head(k);
  // The rack: rails round a sunken deck.
  k.hull('dark', B(1.9, 0.12, 3.3, { y: 0.38, z: -0.35 }), 0.02, { a: 0 });
  k.both(() => {
    k.hull('light', B(0.16, 0.44, 3.4, { x: 1.06, y: 0.34, z: -0.35, tw: 0.7 }), 0.03, { a: 0.1, b: false });
    for (const z of [0.75, -0.35, -1.45]) mine(k, 0.5, 0.56, z);
    k.tube('dark', [[1.0, -0.2, 1.3], [1.35, 0.1, 0.9], [1.4, 0.1, 0.0], [1.15, -0.1, -0.6]], 0.07, 0.07);
  });
  k.hull('steel', B(0.08, 0.5, 3.3, { y: 0.4, z: -0.35 }), 0.02, { a: 0 });
  hatch(k);
};

/** A round mine with a stud each way, sitting at (x, y, z). */
function mine(k: Kit, x: number, y: number, z: number): void {
  k.at([x, y, z], 0, () => {
    k.lathe('dark', [[0.3, -0.12], [0.47, 0.02], [0.49, 0.08]], 16);
    k.lathe('plate', [[0.49, 0.08], [0.49, 0.16], [0.3, 0.32]], 16);
    k.lathe('accent', [[0.3, 0.32], [0.24, 0.42], [0, 0.46]], 14);
    for (let i = 0; i < 4; i++) {
      k.at([0, 0.1, 0], [0, (i / 4 + 0.125) * Math.PI * 2, 0], () => k.cyl('dark', [0, 0, 0.44], [0, 0, 0.6], 0.07, 0.05, 6));
    }
  });
}

/** A blunt head with two eyes, and a pair of sweeping feelers. */
function head(k: Kit): void {
  k.hull(
    'plate',
    S([
      [0.3, -0.2, 2.85], [0.62, -0.3, 2.3], [0.72, 0.15, 1.75], [0.5, 0.55, 1.65], [0.28, 0.3, 2.6],
      [0.66, -0.3, 1.8],
    ]),
    0.05,
    { b: false },
  );
  k.both(() => {
    k.hull('eye', [[0.3, 0.2, 2.68], [0.56, 0.12, 2.42], [0.52, 0.32, 2.25], [0.28, 0.38, 2.45], [0.36, 0.1, 2.3]], 0.012, { a: 0 });
    k.tube('dark', [[0.45, -0.25, 2.5], [0.95, -0.3, 2.9], [1.0, -0.7, 3.4], [0.75, -1.2, 3.7]], 0.06, 0.07);
    k.at([0.72, -1.32, 3.72], [0.2, 0, 0], () => k.lathe('light', [[0, -0.06], [0.4, -0.06], [0.42, 0], [0.38, 0.07], [0, 0.1]], 16));
  });
}

/** The way out: a chute with its flap down and the next mine in it. */
function hatch(k: Kit): void {
  k.hull('dark', S([[0.62, -0.7, -2.0], [0.62, 0.2, -2.0], [0.6, -0.8, -2.75], [0.6, 0.1, -2.55]]), 0.04, { a: 0, v: 0.6 });
  k.both(() => {
    k.hull('base', [[0.6, -0.8, -1.9], [0.86, -0.7, -1.9], [0.6, 0.45, -1.9], [0.84, 0.36, -1.9], [0.6, -0.9, -2.9], [0.76, -0.86, -2.85], [0.6, 0.24, -2.65], [0.76, 0.2, -2.6]], 0.03, { a: 0.12, b: false });
    k.piston([0.7, 0.1, -2.6], [0.66, -0.9, -3.15], 0.05);
  });
  k.hull('light', S([[0.6, 0.42, -1.9], [0.6, 0.5, -2.0], [0.6, 0.2, -2.75], [0.6, 0.3, -2.7]]), 0.03, { a: 0 });
  k.hull('accent', S([[0.56, -0.86, -2.7], [0.56, -0.96, -2.7], [0.5, -1.2, -3.4], [0.5, -1.28, -3.35]]), 0.02, { a: 0 });
  k.at([0, -0.42, -2.62], [0.5, 0, 0], () => k.lathe('steel', [[0.2, -0.24], [0.42, -0.06], [0.42, 0.08], [0.24, 0.24], [0, 0.26]], 16));
  k.muzzle([0, -0.5, -2.95], [0, -0.3, -1], 0.8);
}

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.22, 0, 0], [0.22, 0, 0], 0.24);
  k.hull('base', S([[0.17, 0.05, 0.2], [0.2, -0.6, 0.26], [0.14, -length, 0.18], [0.17, 0, -0.18], [0.18, -0.6, -0.18], [0.14, -length, -0.14]]), 0.04, { a: 0.16, b: false });
};

/** It narrows to the point it stands on. */
const shin = (k: Kit, length: number): void => {
  k.joint([-0.22, 0, 0], [0.22, 0, 0], 0.22);
  k.hull('base', S([[0.15, 0.24, 0.16], [0.18, -0.4, 0.26], [0.07, -length + 0.1, 0.1], [0.14, 0.1, -0.18], [0.14, -0.6, -0.14], [0.07, -length + 0.1, -0.08]]), 0.035, { a: 0.16, b: false });
  k.cyl('dark', [0, -length + 0.4, 0], [0, -length, 0], 0.09, 0.08, 8);
};

const foot = (k: Kit, height: number): void => {
  k.lathe('steel', [[0, -height], [0.09, -height], [0.16, -height + 0.16], [0.12, 0.06], [0, 0.1]], 8, { flat: true });
};

/** The leg `z` along the body on one side, its foot spread away from the middle one's. */
const legAt = (side: 1 | -1, z: number, set: number): MachineLeg => ({
  hip: [side * 1.12, -0.2, z],
  stand: { x: side * 2.7, z: z * 1.45, set },
  toe: side * (Math.PI / 2 - z * 0.42),
});

const legs: MachineLegs = {
  seed: 6300,
  bones: { thigh: 1.6, shin: 3.3, knee: 1 },
  ankle: 0.3,
  stepping: { slack: 1.1, time: 0.085, height: 0.6 },
  legs: [
    legAt(1, 1.35, 0), legAt(-1, 1.35, 1), legAt(1, 0, 1), legAt(-1, 0, 0), legAt(1, -1.35, 0),
    legAt(-1, -1.35, 1),
  ],
  thigh,
  shin,
  foot,
};

export const minelayer: MachineModel = {
  body: { seeds: { main: 6201, sub: 6251, recoil: 6281 }, form: body },
  height: 3.2,
  legs,
};
