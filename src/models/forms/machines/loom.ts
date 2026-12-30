import type { Point } from '../../hull';
import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { S } from '../../shapes';
import { arc, circle, polar, TAU } from './round';

/**
 * The Loom, the second sector's boss: a small bright core with two great
 * rings round it that turn against each other. Both hang from the core's
 * axle. The outer ring's arms and threads pass over the inner ring, and the
 * inner ring's spokes run underneath, so neither ever touches the other.
 */
const body: PartForm = (k, sub) => {
  // The core: a ball of light in a shell of six petals, which lets it out between them.
  k.lathe('eye', [[0.7, -0.86], [1.05, -0.4], [1.14, 0.1], [1.02, 0.6], [0.6, 1.02]], 20);
  for (let i = 0; i < 6; i++) {
    const at = ((i + 0.5) / 6) * TAU;
    k.hull('base', petal(at, 0.4), 0.05, { b: false });
    k.hull('base', petal(at, -0.4).map(([x, y, z]): Point => [x, -y, z]), 0.05, { b: false });
  }
  k.lathe('dark', [[1.2, -0.1], [1.46, -0.07], [1.46, 0.07], [1.2, 0.1]], 24);
  // It has a front, for all that it is round: a visor over a lens.
  k.hull('plate', S([[0.6, 0.6, 1.1], [0.75, 0.9, 0.7], [0.3, 0.42, 2.0], [0.4, 0.8, 1.5], [0.6, 0.3, 1.2], [0.3, 0.3, 1.9]]), 0.04, { b: false });
  k.along([0, -0.05, 1.05], [0, 0.0, 1.75], () => {
    k.lathe('dark', [[0.4, 0], [0.42, 0.5], [0.34, 0.6], [0.26, 0.5]], 16);
    k.lathe('eye', [[0.26, 0.5], [0.14, 0.58], [0, 0.6]], 14);
  });
  // The axle, and the spindle under it.
  k.cyl('dark', [0, 1.2, 0], [0, 2.6, 0], 0.42, 0.34, 18);
  k.cyl('steel', [0, 2.5, 0], [0, 3.6, 0], 0.12, 0.03, 8);
  k.lathe('glow', [[0.36, 2.5], [0.4, 2.56], [0.34, 2.62]], 18);
  k.cyl('dark', [0, -1.2, 0], [0, -2.0, 0], 0.5, 0.4, 18);
  k.hull('light', [...circle(6, 0.5, -1.95), [0, -3.4, 0]], 0.04, { a: 0 });
  sub('spin', [0, 0, 0], outerRing);
  sub('counter', [0, -0.35, 0], innerRing);
};

/** One petal of the core's shell, over the ball at `angle`. `lean` above 0 opens the upper ones a little wider. */
const petal = (angle: number, lean: number): Point[] => {
  const wide = lean > 0 ? 0.34 : 0.42;
  return [
    ...[-wide, 0, wide].flatMap((s) => [polar(1.42, angle + s, 0.16), polar(1.3, angle + s, 0.75)]),
    polar(0.6, angle - wide * 0.8, 1.26), polar(0.6, angle + wide * 0.8, 1.26), polar(1.1, angle - wide, 0.16),
    polar(1.1, angle + wide, 0.16), polar(0.55, angle, 1.1),
  ];
};

/** Twelve blocks on a hoop, six emitters between them, and what holds it all to the axle. */
const outerRing = (k: Kit): void => {
  k.lathe('dark', [[5.75, -0.3], [6.65, -0.3], [6.65, 0.3], [5.75, 0.3], [5.75, -0.3]], 48);
  for (let i = 0; i < 12; i++) {
    const at = ((i + 0.5) / 12) * TAU;
    const role = i % 2 ? 'base' : 'plate';
    arc(k, role, { from: 5.45, to: 6.95, low: -0.5, high: 0.5, at, half: 0.21, bevel: 0.24 }, 0.07, { b: false });
    if (i % 2) arc(k, 'accent', { from: 5.95, to: 6.45, low: 0.46, high: 0.58, at, half: 0.12 }, 0.03, { a: 0 });
  }
  for (let i = 0; i < 6; i++) k.at([0, 0, 0], [0, (i / 6) * TAU, 0], () => emitter(k));
  // The collar on the axle.
  k.lathe('steel', [[0.5, 1.5], [0.82, 1.5], [0.9, 1.6], [0.9, 2.1], [0.82, 2.2], [0.46, 2.2]], 28);
  for (let i = 0; i < 3; i++) {
    k.at([0, 0, 0], [0, (i / 3) * TAU, 0], () => {
      // An arm in two lengths, bent over the inner ring.
      k.hull('base', S([[0.3, 1.55, 0.8], [0.3, 2.1, 0.8], [0.24, 1.3, 3.5], [0.24, 1.75, 3.5]]), 0.06, { b: false });
      k.hull('base', S([[0.24, 1.3, 3.5], [0.24, 1.75, 3.5], [0.42, 0.3, 5.7], [0.36, 0.8, 5.6], [0.42, 0.3, 6.0]]), 0.06, { b: false });
      k.joint([-0.34, 1.52, 3.5], [0.34, 1.52, 3.5], 0.3);
      k.piston([0, 1.2, 1.0], [0, 1.1, 3.3], 0.09);
    });
  }
  // The threads: a pair to each block that has no arm over it.
  for (let i = 0; i < 24; i++) {
    if (i % 8 === 0) continue;
    const at = (i / 24) * TAU;
    k.cyl('steel', polar(0.6, at, 2.18), polar(5.7, at, 0.42), 0.03, 0.03, 4, { flat: true });
  }
};

/** Along +z, where two blocks meet: a pair of prongs with a light between, aimed outward. */
function emitter(k: Kit): void {
  k.hull('light', S([[0.42, -0.56, 5.6], [0.42, 0.62, 5.7], [0.36, -0.5, 7.0], [0.36, 0.5, 7.0], [0.3, 0.7, 6.2]]), 0.06, { a: 0.16, b: false });
  k.both(() => k.hull('accent', [[0.16, 0.34, 6.9], [0.4, 0.3, 6.8], [0.16, -0.34, 6.9], [0.4, -0.3, 6.8], [0.34, 0.14, 7.7], [0.22, 0.14, 7.75], [0.34, -0.14, 7.7], [0.22, -0.14, 7.75]], 0.03, { a: 0 }));
  k.along([0, 0, 6.95], [0, 0, 7.6], () => k.lathe('glow', [[0.18, 0], [0.22, 0.14], [0.1, 0.42], [0, 0.46]], 12));
  k.muzzle([0, 0, 7.6], [0, 0, 1], 1.1);
}

/** Eight blocks with teeth on the inside, and four guns, on spokes from a collar below the core. */
const innerRing = (k: Kit): void => {
  k.lathe('dark', [[3.1, -0.2], [3.85, -0.2], [3.85, 0.2], [3.1, 0.2], [3.1, -0.2]], 40);
  for (let i = 0; i < 8; i++) {
    const at = ((i + 0.5) / 8) * TAU;
    arc(k, i % 2 ? 'light' : 'base', { from: 2.95, to: 4.1, low: -0.34, high: 0.34, at, half: 0.29, bevel: 0.18 }, 0.06, { b: false });
    k.at([0, 0, 0], [0, at, 0], () => k.hull('steel', S([[0.3, -0.16, 3.0], [0.3, 0.16, 3.0], [0.1, -0.08, 2.3], [0.1, 0.08, 2.3]]), 0.03, { a: 0 }));
  }
  k.lathe('steel', [[0.52, -1.3], [0.86, -1.3], [0.94, -1.2], [0.94, -0.95], [0.86, -0.85], [0.6, -0.85]], 28);
  for (let i = 0; i < 4; i++) {
    k.at([0, 0, 0], [0, (i / 4) * TAU, 0], () => {
      k.hull('dark', S([[0.16, -1.24, 0.8], [0.16, -0.92, 0.8], [0.13, -0.3, 3.2], [0.13, 0.0, 3.2]]), 0.04, { a: 0 });
      k.hull('plate', S([[0.36, -0.4, 3.1], [0.36, 0.44, 3.1], [0.3, -0.36, 4.3], [0.3, 0.36, 4.3]]), 0.05, { a: 0.16, b: false });
      k.cyl('dark', [0, 0.02, 4.2], [0, 0.02, 4.75], 0.2, 0.17, 12);
      k.cyl('glow', [0, 0.02, 4.74], [0, 0.02, 4.78], 0.11, 0.11, 10);
      k.muzzle([0, 0.02, 4.82], [0, 0, 1], 0.9);
    });
  }
};

export const loom: MachineModel = {
  body: { seeds: { main: 6801, sub: 6851, recoil: 6881 }, form: body, cell: 0.16 },
  height: 6.3,
  legs: null,
};
