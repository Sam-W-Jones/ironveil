import type { Point } from '../../hull';
import type { Kit } from '../../kit';
import type { MachineLegs, MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';

/**
 * The Bulwark: a wall that walks. Its plate is wider and taller than it is,
 * pale, and bent round its front, so that you can see which side stops shots.
 * It is a piece with a skin of its own, and flashes alone when it does.
 */
const body: PartForm = (k, sub) => {
  k.hull('dark', B(2.0, 1.0, 1.5, { y: -1.2, z: -0.2 }), 0.05, { a: 0 });
  k.cyl('steel', [0, -0.4, -0.2], [0, -0.2, -0.2], 0.9, 0.9, 24);
  k.hull(
    'base',
    S([
      [1.0, -0.3, 0.9], [1.5, 0.3, 0.9], [1.6, 1.5, 0.7], [0.9, 1.9, 0.6], [1.1, -0.3, -1.3], [1.6, 0.3, -1.4],
      [1.6, 1.6, -1.1], [1.0, 2.0, -0.9],
    ]),
    0.07,
    { b: false },
  );
  // The head, low between the shoulders and looking over the plate's notch.
  k.hull('dark', B(1.0, 0.4, 1.0, { y: 1.8, z: -0.1 }), 0.04, { a: 0 });
  k.hull('light', S([[0.42, 2.1, 0.7], [0.5, 2.2, -0.5], [0.4, 2.62, 0.35], [0.36, 2.66, -0.4], [0.52, 2.3, 0.4]]), 0.05, { b: false });
  k.hull('eye', S([[0.32, 2.26, 0.72], [0.32, 2.4, 0.62], [0.05, 2.26, 0.75], [0.05, 2.4, 0.65], [0.3, 2.2, 0.4]]), 0.012, { a: 0 });
  k.both(() => {
    // A shoulder, and the arm and ram that hold the plate.
    k.hull(
      'base',
      [
        [1.5, 1.95, 0.7], [2.3, 1.55, 0.6], [2.45, 0.7, 0.5], [1.55, 0.45, 0.6], [1.5, 1.95, -0.8],
        [2.3, 1.6, -0.8], [2.45, 0.7, -0.7], [1.55, 0.45, -0.7],
      ],
      0.06,
      { b: false },
    );
    k.hull('accent', [[1.75, 1.9, -0.45], [2.25, 1.64, -0.45], [1.75, 1.9, 0.35], [2.25, 1.62, 0.35], [1.7, 1.6, 0.3], [1.7, 1.6, -0.4]], 0.03, { a: 0 });
    k.joint([1.75, 0.75, 0.55], [2.2, 0.75, 0.55], 0.32);
    k.hull('dark', B(0.42, 0.46, 1.8, { x: 1.9, y: 0.3, z: 1.3 }), 0.05, { a: 0 });
    k.piston([1.3, -0.1, 0.7], [1.5, -0.7, 2.2], 0.11);
    k.piston([1.2, 1.5, 0.6], [1.35, 1.1, 2.1], 0.11);
    // The guns stand over the shoulders of the notch.
    k.hull('dark', B(0.36, 0.4, 1.2, { x: 0.8, y: 1.85, z: 0.5 }), 0.04, { a: 0 });
    k.cyl('steel', [0.8, 2.08, 1.0], [0.8, 2.08, 3.0], 0.13, 0.11, 12);
    k.cyl('dark', [0.8, 2.08, 2.7], [0.8, 2.08, 3.2], 0.19, 0.19, 8, { flat: true });
    k.muzzle([0.8, 2.08, 3.24]);
    k.cyl('dark', [0.6, 1.4, -1.3], [0.7, 2.7, -1.7], 0.2, 0.18, 14);
  });
  // The generator on its back, which is where to shoot it.
  k.hull('light', S([[0.7, 0.2, -1.2], [0.8, 1.6, -1.1], [0.6, 0.35, -2.0], [0.62, 1.35, -1.95]]), 0.05, { b: false });
  k.at([0, 0.85, -2.0], [0, Math.PI, 0], () => k.vent(0.9, 0.7, 5));
  sub('shield', [0, 0, 2.0], plate);
};

/** One upright slab of the plate, from x0 to x1, which bends back at its top. */
function slab(k: Kit, [x0, z0]: readonly [number, number], [x1, z1]: readonly [number, number], low: number, top: number): void {
  const thick = 0.34;
  const wall = (y: number, back: number): Point[] => [
    [x0, y, z0 - back], [x1, y, z1 - back], [x0, y, z0 - back - thick], [x1 * 0.96, y, z1 - back - thick],
  ];
  const bend = Math.min(1.1, top - 0.9);
  k.hull('plate', [...wall(low, 0.24), ...wall(low + 0.9, 0), ...wall(bend, 0)], 0.05);
  k.hull('plate', [...wall(bend + 0.02, 0), ...wall(top, 0.42)], 0.05);
}

const plate = (k: Kit): void => {
  // The middle, with a notch over it for the eye, then two slabs each side.
  slab(k, [-0.62, 1.15], [0.62, 1.15], -3.3, 1.9);
  k.both(() => {
    slab(k, [0.66, 1.14], [2.15, 0.72], -3.2, 2.75);
    slab(k, [2.19, 0.7], [3.3, -0.25], -2.7, 2.35);
    k.hull('steel', B(0.14, 5.2, 0.16, { x: 0.64, y: -3.0, z: 1.16 }), 0.03, { a: 0 });
    k.hull('steel', B(0.14, 4.6, 0.16, { x: 2.17, y: -2.7, z: 0.72 }), 0.03, { a: 0 });
    k.hull('accent', [[0.95, 0.5, 1.12], [1.85, 0.5, 0.86], [0.95, 0.9, 1.12], [1.85, 0.9, 0.86], [1.0, 0.7, 0.9], [1.8, 0.7, 0.7]], 0.03, { a: 0 });
    k.hull('dark', B(0.8, 1.2, 0.4, { x: 1.7, y: -0.2, z: 0.36 }), 0.04, { a: 0 });
  });
  // A strip across it that lights when it stops a shot.
  k.hull('glow', B(0.9, 0.12, 0.06, { y: 0.62, z: 1.16 }), 0.01, { a: 0 });
};

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.42, 0, 0], [0.5, 0, 0], 0.5);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.3);
  k.hull(
    'base',
    [
      [-0.4, -0.1, 0.5], [0.56, 0.2, 0.5], [-0.44, -length + 0.3, 0.46], [0.6, -length + 0.3, 0.46],
      [-0.4, -0.15, -0.5], [0.56, 0.15, -0.5], [-0.36, -length + 0.4, -0.4], [0.52, -length + 0.4, -0.4],
      [0.74, -0.8, 0.1],
    ],
    0.06,
    { b: false },
  );
  k.piston([0.1, -0.5, -0.6], [0.05, -length - 0.1, -0.42], 0.09);
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.44, 0, 0], [0.5, 0, 0], 0.44);
  k.cyl('dark', [0, 0, 0], [0, -length, 0], 0.26);
  k.hull(
    'base',
    [
      [-0.38, 0.34, 0.44], [0.44, 0.34, 0.44], [-0.52, -0.4, 0.62], [0.58, -0.4, 0.62], [-0.44, -length + 0.2, 0.5],
      [0.5, -length + 0.2, 0.5], [-0.4, 0.1, -0.2], [0.46, 0.1, -0.2], [-0.5, -0.7, -0.56], [0.56, -0.7, -0.56],
      [-0.4, -length + 0.2, -0.4], [0.46, -length + 0.2, -0.4],
    ],
    0.06,
    { b: false },
  );
};

const foot = (k: Kit, height: number): void => {
  k.joint([-0.36, 0, 0], [0.4, 0, 0], 0.32);
  k.hull(
    'base',
    S([
      [0.42, 0.14, 0.34], [0.62, -height + 0.26, 0.85], [0.74, -height, 1.0], [0.78, -height, -0.8],
      [0.62, -height + 0.26, -0.75], [0.42, 0.1, -0.4],
    ]),
    0.05,
    { a: 0.16, b: false },
  );
};

const legs: MachineLegs = {
  seed: 6100,
  bones: { thigh: 1.95, shin: 2.1, knee: 1 },
  ankle: 0.72,
  stepping: { slack: 1.3, time: 0.11, height: 0.6 },
  legs: [
    { hip: [1.2, -0.75, -0.3], stand: { x: 1.5, z: -0.4, set: 0 }, toe: 0.12 },
    { hip: [-1.2, -0.75, -0.3], stand: { x: -1.5, z: -0.7, set: 1 }, toe: -0.12 },
  ],
  thigh,
  shin,
  foot,
};

export const bulwark: MachineModel = {
  body: { seeds: { main: 6001, sub: 6051, recoil: 6081 }, form: body },
  height: 4.4,
  legs,
};
