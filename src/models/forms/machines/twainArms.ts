import type { ArmShape } from '../../arms';
import type { Point } from '../../hull';
import type { Kit } from '../../kit';
import { B, S } from '../../shapes';

/**
 * The arms of the Twain, each along +z from its shoulder. Both bodies use the
 * same two, on opposite sides, so neither has an outside of its own.
 */

/** How far under the shoulder what they carry lies. */
const UNDER = -1.15;

/** From the shoulder down to an elbow just behind what it carries. */
function upperArm(k: Kit): void {
  k.cyl('dark', [-0.36, 0, 0], [0.36, 0, 0], 0.44, 0.44, 16);
  k.hull('plate', S([[0.42, 0.1, -0.5], [0.44, 0.16, 0.5], [0.34, 0.5, -0.28], [0.34, 0.52, 0.3], [0.42, -0.35, 0.55], [0.4, -0.35, -0.5]]), 0.05, { b: false });
  k.hull('base', S([[0.22, -0.2, 0.26], [0.22, -0.2, -0.26], [0.2, UNDER, 0.42], [0.2, UNDER, 0]]), 0.04, { b: false });
  k.both(() => k.piston([0.3, -0.15, -0.3], [0.24, UNDER + 0.05, -0.2], 0.06));
}

const gun = (k: Kit): void => {
  upperArm(k);
  k.at([0, UNDER, 0], 0, () => {
    k.joint([-0.4, 0, 0.2], [0.4, 0, 0.2], 0.3);
    k.hull('base', S([[0.3, -0.36, -1.1], [0.3, 0.26, -1.1], [0.36, -0.36, 1.2], [0.36, 0.3, 1.3], [0.2, 0.44, -0.6], [0.2, 0.46, 0.9]]), 0.06, { b: false });
    k.hull('dark', S([[0.24, -0.3, -1.6], [0.24, 0.14, -1.6], [0.2, -0.3, -1.0], [0.2, 0.2, -1.0]]), 0.04, { a: 0 });
    k.hull('light', B(0.4, 0.95, 0.7, { y: -1.2, z: 0.75, sz: 0.1 }), 0.04, { b: false });
    // Lit while it is the one in use: see arms.ts.
    k.hull('glow', B(0.14, 0.08, 1.3, { y: 0.42, z: 0.15 }), 0.01, { a: 0 });
    k.cyl('dark', [0, 0.62, 0.85], [0, 0.62, 1.5], 0.13, 0.16, 12);
    k.both(() => k.hull('steel', [[0.36, -0.2, -0.5], [0.42, -0.16, -0.4], [0.38, 0.12, -0.5], [0.42, 0.08, -0.4], [0.4, -0.2, 0.9], [0.45, -0.16, 0.8], [0.4, 0.12, 0.9], [0.45, 0.08, 0.8]], 0.02, { a: 0 }));
  });
};

/** A thin barrel between two rails, longer than all the rest of it. */
const barrel = (k: Kit): void => {
  k.at([0, UNDER, 0], 0, () => {
    k.cyl('steel', [0, 0, 1.0], [0, 0, 5.3], 0.13, 0.11, 14);
    k.cyl('dark', [0, 0, 1.2], [0, 0, 2.0], 0.24, 0.22, 14);
    k.hull('light', S([[0.13, 0.14, 1.4], [0.13, 0.32, 1.5], [0.1, 0.12, 4.3], [0.08, 0.2, 4.2]]), 0.03, { b: false });
    k.hull('light', S([[0.13, -0.14, 1.4], [0.13, -0.32, 1.5], [0.1, -0.12, 3.7], [0.08, -0.2, 3.6]]), 0.03, { a: 0 });
    for (const z of [2.6, 3.5]) k.hull('dark', B(0.4, 0.5, 0.26, { y: -0.24, z }), 0.04, { a: 0 });
    k.cyl('base', [0, 0, 4.9], [0, 0, 5.6], 0.24, 0.26, 8, { flat: true, ph: 0.5 });
    k.cyl('glow', [0, 0, 5.59], [0, 0, 5.63], 0.13, 0.13, 12);
    k.muzzle([0, 0, 5.7], [0, 0, 1], 1.3);
  });
};

export const twainGun: ArmShape = { seed: 7700, draw: gun, slide: barrel };

/** A cutter as long as the gun: one ground edge, a square end, and flat on, so that its breadth shows from above. */
const blade = (k: Kit): void => {
  upperArm(k);
  k.at([0, UNDER, 0], 0, () => {
    k.joint([-0.4, 0, 0.2], [0.4, 0, 0.2], 0.32);
    k.hull('base', S([[0.34, -0.3, -0.5], [0.34, 0.3, -0.5], [0.44, -0.3, 1.2], [0.42, 0.32, 1.2], [0.24, 0.46, 0], [0.24, -0.42, 0.9]]), 0.05, { b: false });
    k.hull('plate', S([[0.3, 0.32, -0.1], [0.34, 0.34, 1.0], [0.18, 0.5, 0.1], [0.2, 0.5, 0.8]]), 0.03, { b: false });
    // The clamp that grips it.
    k.hull('dark', S([[0.64, -0.2, 1.1], [0.64, 0.2, 1.1], [0.54, -0.2, 1.8], [0.54, 0.2, 1.8]]), 0.05, { a: 0 });
    k.both(() => k.cyl('steel', [0.42, 0.16, 1.45], [0.42, 0.27, 1.45], 0.1, 0.1, 6, { flat: true }));
    // Its back is a thick bar, with a groove along it that lights. Its edge is bare.
    k.hull('light', [-0.1, 0.1].flatMap((y): Point[] => [[-0.42, y, 1.7], [0.1, y, 1.7], [-0.42, y, 5.7], [0.1, y, 6.1]]), 0.03, { a: 0.1, b: false });
    k.hull('steel', [[0.02, -0.07, 1.8], [0.02, 0.07, 1.8], [0.52, 0, 2.0], [0.02, -0.07, 6.05], [0.02, 0.07, 6.05], [0.52, 0, 6.45]], 0.012, { a: 0, v: 1.3 });
    k.hull('dark', B(0.24, 0.05, 3.3, { x: -0.18, y: 0.08, z: 3.6 }), 0.01, { a: 0 });
    k.hull('glow', B(0.07, 0.05, 3.1, { x: -0.18, y: 0.11, z: 3.6 }), 0.01, { a: 0 });
    for (const z of [2.6, 3.6, 4.6]) k.hull('dark', B(0.6, 0.23, 0.12, { x: -0.16, y: -0.11, z }), 0.02, { a: 0 });
  });
};

export const twainBlade: ArmShape = { seed: 7710, draw: blade };
