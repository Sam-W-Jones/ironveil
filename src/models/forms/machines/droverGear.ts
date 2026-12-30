import type { Kit } from '../../kit';
import { B, S } from '../../shapes';
import { TAU } from './round';

/** How far each of the gun's three barrels points to its left, in radians: it fires fans. */
const SPREAD = [0.2, 0, -0.2] as const;

/** The gun on its mount, right of the cab, which tips up and down. */
const cradle = (k: Kit): void => {
  k.joint([-0.95, 0, 0], [0.95, 0, 0], 0.42);
  k.hull('base', S([[0.72, -0.5, 1.0], [0.72, 0.42, 1.0], [0.62, 0.62, -0.2], [0.72, -0.5, -1.1], [0.66, 0.4, -1.2]]), 0.06, { b: false });
  k.hull('plate', S([[0.52, 0.56, 0.7], [0.5, 0.72, -0.2], [0.5, 0.5, -1.0], [0.4, 0.78, 0.2]]), 0.04, { b: false });
  // The box that feeds it, and its belt.
  k.hull('light', B(0.8, 1.0, 1.4, { x: -1.35, y: -0.6, z: -0.3 }), 0.05, { b: false });
  k.tube('dark', [[-1.2, 0.4, 0.1], [-1.0, 0.75, 0.3], [-0.6, 0.6, 0.5]], 0.16, 0.16);
};

const barrels = (k: Kit): void => {
  for (const turn of SPREAD) {
    k.at([Math.sign(turn) * 0.42, 0, 0.7], [0, turn, 0], () => {
      k.cyl('dark', [0, 0, 0], [0, 0, 0.9], 0.24, 0.22, 14);
      k.cyl('steel', [0, 0, 0.8], [0, 0, 2.5], 0.15, 0.14, 12);
      k.cyl('base', [0, 0, 2.2], [0, 0, 2.8], 0.24, 0.24, 8, { flat: true, ph: 0.5 });
      k.cyl('glow', [0, 0, 2.79], [0, 0, 2.82], 0.12, 0.12, 10);
      k.muzzle([0, 0, 2.86], [0, 0, 1], 1.3);
    });
  }
};

export const droverGun = { cradle, barrels };

/** The fan over the engine, in a cowl. */
export const droverFan = (k: Kit): void => {
  k.lathe('dark', [[1.02, -0.2], [1.02, 0.02], [0.96, 0.02], [0.96, -0.2]], 24);
  k.cyl('steel', [0, -0.15, 0], [0, 0.08, 0], 0.28, 0.2, 12);
  for (let i = 0; i < 7; i++) {
    k.at([0, -0.06, 0], [0, (i / 7) * TAU, 0], () =>
      k.at([0, 0, 0.6], [0, 0, 0.5], () => k.hull('dark', B(0.34, 0.04, 0.72), 0.01, { a: 0, v: 1.6 })),
    );
  }
};

/** What a crew straps to the outside of a hauler: cans, a tool chest, a spare wheel, rope. Little of it is the same on both sides. */
export function droverStowage(k: Kit): void {
  // On the left, over the back wheels: a chest, and a rack of two cans.
  const chest = k.hull('light', B(0.95, 0.75, 2.2, { x: 3.2, y: -0.55, z: -3.9, tw: 0.9 }), 0.05, { plain: true, b: false });
  k.decal(chest, [1, 0.2, 0], 'TOOLS', 0.9, 0.45);
  for (const z of [-3.3, -4.5]) k.hull('steel', B(0.16, 0.3, 0.22, { x: 3.66, y: -0.2, z }), 0.02, { a: 0 });
  for (const z of [-6.1, -6.8]) {
    k.hull('base', B(0.78, 1.05, 0.52, { x: 3.15, y: -0.55, z, tw: 0.86 }), 0.06, { a: 0.1, b: false });
    k.hull('steel', B(0.5, 0.14, 0.12, { x: 3.15, y: 0.52, z }), 0.02, { a: 0 });
  }
  k.hull('dark', B(0.92, 0.14, 1.5, { x: 3.15, y: 0.02, z: -6.45 }), 0.02, { a: 0 });
  // On the right: a spare wheel against the frame, and rope on a hook.
  k.at([-3.0, 0.7, -3.9], [0, 0, Math.PI / 2], () => {
    k.lathe('dark', [[0.62, -0.3], [1.1, -0.32], [1.26, -0.2], [1.26, 0.2], [1.1, 0.32], [0.66, 0.26]], 20, { v: 0.9 });
    k.lathe('steel', [[0.66, 0.24], [0.6, 0.1], [0.3, 0.06], [0, 0.06]], 16);
  });
  k.at([-3.0, -0.4, -6.5], 0, () => {
    k.lathe('dark', [[0.36, -0.1], [0.68, -0.1], [0.76, 0.06], [0.67, 0.2], [0.74, 0.34], [0.62, 0.48], [0.44, 0.48], [0.36, 0.3], [0.36, -0.1]], 16, { v: 1.4 });
  });
  // Rails up the engine's sides, a hatch on its deck, and work lamps behind the ram.
  k.both((side) => {
    k.tube('steel', [[2.2, 2.05, 1.2], [2.4, 2.45, 1.0], [2.4, 2.45, -0.6], [2.2, 2.05, -0.8]], 0.05, 0.4);
    k.hull('light', B(0.62, 0.34, 0.5, { x: 3.2, y: -0.5, z: 4.4 }), 0.04, { a: 0 });
    if (side < 0) k.hull('light', B(0.8, 0.7, 1.7, { x: 3.2, y: -0.55, z: 0.1, tw: 0.9 }), 0.05, { b: false });
    else k.cyl('dark', [3.25, 0.0, 1.0], [3.25, 0.0, -1.0], 0.44, 0.44, 14);
  });
  k.cyl('steel', [3.25, 0.0, 0.5], [3.25, 0.0, 0.36], 0.48, 0.48, 14);
  k.cyl('steel', [3.25, 0.0, -0.36], [3.25, 0.0, -0.5], 0.48, 0.48, 14);
}
