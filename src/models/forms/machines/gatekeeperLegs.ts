import type { Kit } from '../../kit';
import type { MachineLeg, MachineLegs } from '../../machine';
import { B, S } from '../../shapes';
import { circle, polar } from './round';

/** The Gatekeeper's legs: a boom out to a high knee, and a pillar down from it. */

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.8, 0, 0], [0.8, 0, 0], 0.86);
  k.hull('dark', B(0.9, length, 0.9, { y: -length }), 0.07, { a: 0 });
  // Plates along the top of the boom, the side seen from above.
  k.hull(
    'base',
    S([
      [0.62, -0.5, 0.86], [0.86, -1.5, 1.12], [0.66, -length + 0.5, 0.95], [0.62, -0.5, -0.4], [0.86, -1.5, -0.5],
      [0.66, -length + 0.5, -0.45],
    ]),
    0.09,
    { b: false },
  );
  k.hull('plate', S([[0.42, -0.9, 0.98], [0.58, -1.6, 1.16], [0.42, -length + 0.9, 1.0], [0.34, -1.1, 1.24], [0.34, -length + 1.2, 1.22]]), 0.05, { b: false });
  // Two rams under it do the lifting.
  k.both(() => k.piston([0.46, -0.5, -0.86], [0.4, -length + 0.2, -0.92], 0.2));
  k.hull('steel', B(1.3, 0.24, 0.4, { y: -length + 0.1, z: -0.86 }), 0.04, { a: 0 });
  k.hull('steel', B(1.3, 0.24, 0.4, { y: -0.6, z: -0.8 }), 0.04, { a: 0 });
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.86, 0, 0], [0.86, 0, 0], 0.82);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.42, 0.36, 20);
  // A cap over the knee.
  k.hull(
    'base',
    S([
      [0.7, 0.8, 0.5], [0.92, 0.0, 1.05], [0.7, -0.9, 1.1], [0.6, 0.95, -0.5], [0.8, 0.1, -0.7], [0.72, -0.9, 0.2],
    ]),
    0.09,
    { b: false },
  );
  k.hull('accent', S([[0.4, 0.7, 0.86], [0.55, 0.05, 1.18], [0.34, -0.6, 1.24], [0.4, 0.3, 0.7]]), 0.04, { a: 0 });
  // The greave: broad below the knee, and drawn in to the ankle.
  k.hull(
    'base',
    S([
      [0.7, -1.0, 0.95], [0.92, -2.0, 1.05], [0.56, -length + 0.8, 0.66], [0.7, -1.0, -0.5], [0.9, -2.2, -0.75],
      [0.54, -length + 0.8, -0.5],
    ]),
    0.1,
    { b: false },
  );
  k.hull('plate', S([[0.4, -1.4, 1.12], [0.52, -2.1, 1.18], [0.26, -length + 1.4, 0.9], [0.3, -1.8, 1.3], [0.2, -length + 1.8, 1.06]]), 0.05, { b: false });
  k.both(() => k.piston([0.72, -2.2, -0.75], [0.5, -length + 0.1, -0.62], 0.16));
  k.tube('dark', [[0.8, -0.3, -0.4], [1.15, -1.0, -0.5], [1.1, -2.0, -0.4], [0.8, -2.6, -0.3]], 0.13, 0.2);
  k.at([0, -2.2, -0.86], [0, Math.PI, 0], () => k.vent(0.8, 0.9, 4));
};

/** A broad pad with four toes. */
const foot = (k: Kit, height: number): void => {
  k.joint([-0.6, 0, 0], [0.6, 0, 0], 0.56);
  k.hull('dark', [...circle(8, 0.9, -height + 0.2), ...circle(8, 0.55, -0.1)], 0.05, { a: 0 });
  k.hull('base', [...circle(8, 1.3, -height), ...circle(8, 1.25, -height + 0.26), ...circle(8, 0.8, -height + 0.6)], 0.07, { a: 0.1, b: false });
  for (const angle of [0, 1.25, -1.25, Math.PI]) {
    k.at([0, 0, 0], [0, angle, 0], () =>
      k.hull(
        'base',
        S([[0.36, -height + 0.72, 0.6], [0.5, -height + 0.3, 1.4], [0.3, -height, 2.0], [0.52, -height, 0.8], [0.34, -height + 0.2, 1.9], [0.3, -height + 0.3, 0.5]]),
        0.06,
        { a: 0 },
      ),
    );
  }
};

/** The leg on `side`, in front for 1 along z and behind for -1. */
const legAt = (side: 1 | -1, along: 1 | -1, set: number): MachineLeg => {
  const toe = side * (along > 0 ? 0.92 : Math.PI - 0.92);
  const [x, , z] = polar(3.8, toe, 0);
  return { hip: [side * 3.0, -1.1, along * 3.0], stand: { x: side * 3.0 + x, z: along * 3.0 + z, set }, toe };
};

export const gatekeeperLegs: MachineLegs = {
  seed: 6700,
  bones: { thigh: 3.8, shin: 6.3, knee: 1 },
  ankle: 1.1,
  stepping: { slack: 3.6, time: 0.26, height: 1.4 },
  legs: [legAt(1, 1, 0), legAt(-1, 1, 1), legAt(1, -1, 1), legAt(-1, -1, 0)],
  thigh,
  shin,
  foot,
};
