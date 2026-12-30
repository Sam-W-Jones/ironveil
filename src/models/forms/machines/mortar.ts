import type { Kit } from '../../kit';
import type { MachineLeg, MachineLegs, MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';
import { circle, polar, TAU } from './round';

/** How far the tube is tipped up: far enough that its mouth is what you see from above. */
const TILT = (55 * Math.PI) / 180;

/**
 * The Mortar: a tub on four short legs with a tube as wide as the rest of it.
 * From above it is a ring with a dark middle, which nothing else has.
 */
const body: PartForm = (k, sub) => {
  k.hull('dark', [...circle(8, 1.2, -0.75, TAU / 16), ...circle(8, 1.6, -0.2, TAU / 16)], 0.05, { a: 0 });
  k.hull(
    'base',
    [...circle(8, 1.85, -0.3, TAU / 16), ...circle(8, 1.95, 0.05, TAU / 16), ...circle(8, 1.6, 0.5, TAU / 16)],
    0.06,
    { b: false },
  );
  k.cyl('steel', [0, 0.48, 0], [0, 0.6, 0], 1.38, 1.38, 30);
  // Its brow and its eye look out under the tube.
  k.hull('plate', S([[0.6, 0.0, 1.98], [0.75, 0.55, 1.5], [0.5, -0.3, 1.9], [0.85, 0.05, 1.6], [0.6, 0.3, 1.2]]), 0.04);
  k.hull('eye', S([[0.36, 0.12, 2.0], [0.36, 0.24, 1.9], [0.08, 0.14, 2.03], [0.08, 0.26, 1.93], [0.3, 0.1, 1.7]]), 0.012, { a: 0 });
  k.both(() => {
    // The cheeks that hold the tube, each on its own ram.
    k.hull(
      'base',
      [
        [1.12, 0.4, 0.55], [1.5, 0.4, 0.45], [1.12, 0.4, -1.15], [1.5, 0.4, -1.05], [1.14, 1.5, 0.15],
        [1.4, 1.42, 0.1], [1.14, 1.5, -0.7], [1.4, 1.42, -0.65],
      ],
      0.05,
      { b: false },
    );
    k.joint([1.2, 1.05, -0.3], [1.62, 1.05, -0.3], 0.34);
    k.piston([0.95, 0.5, 1.1], [0.86, 1.75, 0.75], 0.1);
    k.hull('accent', [[1.56, 0.5, 0.75], [1.86, 0.1, 0.8], [1.56, 0.5, -0.1], [1.86, 0.1, -0.1], [1.5, 0.2, 0.7], [1.5, 0.2, 0]], 0.03, { a: 0 });
  });
  rack(k);
  sub('aim', [0, 1.05, -0.3], cradle, [-TILT, 0, 0]);
  sub.recoil(tube);
};

/** Three shells standing ready behind, noses up. */
function rack(k: Kit): void {
  k.hull('dark', B(2.5, 0.5, 0.9, { y: 0, z: -1.85 }), 0.05, { a: 0 });
  k.hull('light', B(2.7, 0.24, 0.14, { y: 0.62, z: -2.3 }), 0.03, { a: 0.1 });
  for (const x of [-0.82, 0, 0.82]) {
    k.at([x, 0.3, -1.85], [-0.14, 0, 0], () => {
      k.lathe('steel', [[0, 0], [0.32, 0], [0.34, 0.05], [0.34, 0.75], [0.3, 0.8]], 14);
      k.lathe('accent', [[0.31, 0.8], [0.28, 1.0], [0.16, 1.24], [0.06, 1.34], [0, 1.35]], 14);
    });
  }
}

const cradle = (k: Kit): void => {
  // In two halves, so that nothing crosses the bore.
  k.both(() => k.joint([0.8, 0, 0], [1.12, 0, 0], 0.4));
  k.hull('dark', S([[0.5, -1.12, -0.7], [0.5, -1.12, 1.2], [0.7, -0.7, -0.8], [0.7, -0.7, 1.4], [0.4, -0.6, 0.2]]), 0.05, { a: 0 });
};

const tube = (k: Kit): void => {
  k.along([0, 0, -1.2], [0, 0, 1], () => {
    // The breech, the barrel in two bands, and a lip as thick as armour.
    k.lathe('dark', [[0, 0], [0.62, 0], [0.8, 0.2], [0.84, 0.7]], 24);
    k.lathe('base', [[0.84, 0.6], [1.0, 0.66], [1.02, 1.5], [0.92, 1.6]], 16, { flat: true });
    k.lathe('dark', [[0.86, 1.55], [0.86, 2.7]], 24);
    k.lathe('steel', [[0.86, 1.95], [0.93, 1.98], [0.93, 2.12], [0.86, 2.15]], 24);
    k.lathe('base', [[0.86, 2.6], [1.06, 2.7], [1.14, 2.85], [1.14, 3.4]], 16, { flat: true });
    k.lathe('plate', [[1.14, 3.4], [1.08, 3.52], [0.84, 3.52], [0.78, 3.44]], 16, { flat: true });
    k.lathe('dark', [[0.78, 3.44], [0.74, 1.6], [0.7, 1.5]], 24, { v: 0.6 });
    k.lathe('glow', [[0.7, 1.5], [0.3, 1.4], [0, 1.4]], 20);
  });
  for (let i = 0; i < 4; i++) {
    k.at([0, 0, 0], [0, 0, ((i + 0.5) / 4) * TAU], () =>
      k.hull('accent', S([[0.2, 1.1, 1.75], [0.2, 1.24, 1.8], [0.17, 1.1, 2.15], [0.17, 1.22, 2.1]]), 0.02, { a: 0 }),
    );
  }
  k.muzzle([0, 0, 2.36], [0, 0, 1], 2);
};

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.42, 0, 0], [0.42, 0, 0], 0.36);
  k.hull('dark', B(0.44, length, 0.4, { y: -length }), 0.04, { a: 0 });
  k.hull(
    'base',
    S([
      [0.34, 0.1, 0.4], [0.42, -0.7, 0.52], [0.34, -length + 0.1, 0.42], [0.34, 0.05, -0.12], [0.42, -0.7, -0.2],
      [0.34, -length + 0.1, -0.12],
    ]),
    0.05,
    { b: false },
  );
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.42, 0, 0], [0.42, 0, 0], 0.4);
  k.cyl('steel', [0, -0.6, 0], [0, -length, 0], 0.17, 0.17, 14);
  k.hull(
    'base',
    S([
      [0.34, 0.36, 0.34], [0.46, -0.3, 0.54], [0.36, -1.25, 0.4], [0.32, 0.2, -0.3], [0.42, -0.5, -0.36],
      [0.34, -1.25, -0.28],
    ]),
    0.05,
    { b: false },
  );
};

const foot = (k: Kit, height: number): void => {
  k.cyl('dark', [0, 0.1, 0], [0, -height + 0.2, 0], 0.26, 0.3, 14);
  k.hull('base', [...circle(6, 0.74, -height), ...circle(6, 0.7, -height + 0.16), ...circle(6, 0.38, -height + 0.36)], 0.04, { a: 0 });
};

/** The leg at `angle` from ahead. */
const legAt = (angle: number, set: number): MachineLeg => {
  const [x, , z] = polar(3.0, angle, 0);
  return { hip: polar(1.72, angle, -0.25), stand: { x, z, set }, toe: angle };
};

const legs: MachineLegs = {
  seed: 5900,
  bones: { thigh: 1.45, shin: 2.15, knee: 1 },
  ankle: 0.46,
  stepping: { slack: 1.1, time: 0.09, height: 0.55 },
  legs: [legAt(TAU / 8, 0), legAt(-TAU / 8, 1), legAt((TAU * 3) / 8, 1), legAt((-TAU * 3) / 8, 0)],
  thigh,
  shin,
  foot,
};

export const mortar: MachineModel = {
  body: { seeds: { main: 5801, sub: 5851, recoil: 5881 }, form: body },
  height: 2.6,
  legs,
};
