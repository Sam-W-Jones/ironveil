import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';
import { droverFan, droverGun, droverStowage } from './droverGear';
import { droverRam } from './droverRam';
import { droverWheels } from './droverWheels';

/**
 * The Drover, the first sector's second boss: a hauler with a ram for a face.
 * The ram is pale and wider than the rest of it, and all behind that is dark
 * and open, so from above it is a T that points where it will go. Its cab
 * stands to the left and its gun to the right. The ram is in droverRam.ts,
 * its gun and its fan in droverGear.ts and its wheels in droverWheels.ts.
 */
const body: PartForm = (k, sub) => {
  chassis(k);
  droverRam(k);
  cab(k);
  engine(k);
  cargo(k);
  tow(k);
  droverStowage(k);
  sub('counter', [1.0, 2.36, 0.1], droverFan);
  sub('aim', [-1.75, 3.0, 2.7], droverGun.cradle);
  sub.recoil(droverGun.barrels);
};

/** The frame, a deck on it, and what holds the wheels. */
function chassis(k: Kit): void {
  k.hull('dark', B(3.5, 1.4, 12.4, { y: -2.2, z: -1.2, tw: 1.05 }), 0.08, { a: 0 });
  k.hull('light', B(4.9, 0.3, 12.2, { y: -0.78, z: -1.4 }), 0.05, { a: 0 });
  k.both(() => {
    k.hull('base', B(0.34, 0.95, 12.6, { x: 1.95, y: -1.85, z: -1.2 }), 0.06, { a: 0 });
    // A mudguard over each pair of wheels, turned down along its outer edge.
    for (const z of [1.95, -4.75]) {
      k.hull(
        'base',
        [
          [2.0, -0.5, z + 3.1], [3.7, -0.55, z + 3.0], [4.15, -0.95, z + 2.8], [2.0, -0.74, z + 3.1], [4.1, -1.12, z + 2.8],
          [2.0, -0.5, z - 3.1], [3.7, -0.55, z - 3.0], [4.15, -0.95, z - 2.8], [2.0, -0.74, z - 3.1], [4.1, -1.12, z - 2.8],
        ],
        0.05,
        { b: false },
      );
      k.hull('accent', [[3.3, -0.5, z + 2.5], [3.62, -0.5, z + 2.5], [3.3, -0.4, z + 2.4], [3.6, -0.4, z + 2.4], [3.3, -0.5, z - 2.5], [3.62, -0.5, z - 2.5], [3.3, -0.4, z - 2.4], [3.6, -0.4, z - 2.4]], 0.02, { a: 0 });
    }
    for (const { z } of droverWheels.at) {
      k.cyl('dark', [1.6, -2.45, z], [3.1, -2.5, z], 0.46, 0.38, 14);
      k.piston([2.3, -0.9, z + 0.5], [2.9, -2.3, z + 0.16], 0.12);
    }
    k.tube('dark', [[2.2, -1.2, 4.9], [2.5, -0.9, 4.0], [2.3, -1.1, 2.6], [2.5, -0.95, 1.2]], 0.12, 0.2);
  });
}

/** The cab, to the left of its middle, with its window across the slope of its front. */
function cab(k: Kit): void {
  k.at([1.5, 0, 0], 0, () => {
    k.hull('dark', B(2.8, 0.4, 3.0, { y: -0.45, z: 3.3 }), 0.05, { a: 0 });
    k.hull(
      'base',
      S([
        [1.3, 0.0, 4.75], [1.4, 0.0, 1.9], [1.36, 1.7, 4.7], [1.42, 1.8, 1.9], [1.05, 3.05, 3.7], [1.12, 3.2, 2.0],
      ]),
      0.09,
      { b: false },
    );
    const roof = k.hull(
      'plate',
      S([[0.86, 3.08, 3.56], [0.95, 3.2, 2.06], [0.76, 3.38, 3.36], [0.82, 3.5, 2.2]]),
      0.05,
      { b: false, plain: true },
    );
    k.decal(roof, [0, 1, 0.1], '14', 1.1, 0.55, { up: [0, 0, -1], dark: true });
    // A visor plate over the slit, and the slit in two.
    k.hull('light', S([[1.22, 2.5, 4.36], [1.14, 2.94, 4.0], [1.26, 2.6, 4.02], [1.16, 2.98, 3.74]]), 0.03, { a: 0 });
    k.both(() =>
      k.hull('eye', [[0.12, 2.0, 4.64], [1.1, 2.0, 4.6], [0.12, 2.4, 4.36], [1.06, 2.4, 4.32], [0.6, 2.1, 4.1]], 0.015, { a: 0 }),
    );
    k.hull('steel', B(0.12, 0.5, 0.1, { y: 1.96, z: 4.62, sz: -0.3 }), 0.02, { a: 0 });
    // A door on its open side, with a step and a rail.
    const door = k.hull('light', [[1.4, 0.2, 4.0], [1.4, 0.2, 2.5], [1.5, 1.6, 3.9], [1.5, 1.6, 2.5], [1.54, 0.3, 3.9], [1.54, 0.3, 2.6]], 0.04, { a: 0, plain: true });
    k.decal(door, [1, 0, 0], 'D-14', 0.9, 0.45, { y: 0.1 });
    k.tube('steel', [[1.5, 1.9, 4.2], [1.72, 2.0, 4.0], [1.72, 2.05, 2.4], [1.5, 1.95, 2.2]], 0.05, 0.4);
    k.cyl('steel', [-0.9, 3.1, 2.2], [-1.15, 5.7, 1.7], 0.05, 0.025, 6);
    k.cyl('dark', [0.55, 3.3, 2.5], [0.55, 3.75, 2.5], 0.3, 0.26, 14);
    k.cyl('eye', [0.55, 3.5, 2.7], [0.55, 3.52, 2.82], 0.13, 0.1, 10);
  });
}

/** The engine behind the cab, the block beside it that the gun stands on, and four stacks. */
function engine(k: Kit): void {
  k.hull(
    'base',
    S([[2.5, -0.4, 1.7], [2.6, 1.6, 1.6], [2.0, 2.2, 1.5], [2.5, -0.4, -1.7], [2.6, 1.6, -1.6], [2.0, 2.2, -1.5]]),
    0.09,
    { b: false },
  );
  k.both((side) => {
    k.at([2.56, 0.7, 0], [0, Math.PI / 2, 0.02], () => k.vent(2.3, 1.2, 6));
    k.hull('glow', B(0.05, 0.14, 2.2, { x: 2.62, y: -0.12, z: 0 }), 0.01, { a: 0 });
    for (const [x, top] of [[2.35, 4.4], [1.45, 5.0]] as const) stack(k, x, side > 0 ? top : top - 0.35);
  });
  // An air drum on the right, and the block in front of it.
  k.at([-1.4, 0, 0.2], 0, () => {
    k.lathe('dark', [[0.72, 2.1], [0.72, 2.5], [0.82, 2.54], [0.82, 3.0], [0.5, 3.2], [0, 3.22]], 18);
    k.lathe('steel', [[0.84, 2.66], [0.88, 2.7], [0.88, 2.8], [0.84, 2.84]], 18);
    for (let i = 0; i < 3; i++) k.at([0, 3.1, 0], [0, (i / 3) * Math.PI, 0], () => k.hull('light', B(1.3, 0.16, 0.14, { tw: 0.6 }), 0.03, { a: 0 }));
  });
  k.at([-1.6, 0, 0], 0, () => {
    k.hull('light', S([[1.15, -0.4, 4.6], [1.2, 1.3, 4.5], [1.0, 1.9, 3.9], [1.2, -0.4, 1.8], [1.2, 1.9, 1.8]]), 0.07, { b: false });
    k.at([0, 0.7, 4.6], [-0.06, 0, 0], () => k.vent(1.7, 1.1, 5));
    k.cyl('dark', [-0.15, 1.8, 2.7], [-0.15, 2.4, 2.7], 0.8, 0.66, 20);
  });
}

/** One exhaust, leaning back, in a guard of bare steel. What it blows is lit as it winds up, and burns as it charges. */
function stack(k: Kit, x: number, top: number): void {
  const [z, back] = [-1.25, 1.15];
  const at = (share: number): [number, number, number] => [x + 0.2 * share, 1.7 + (top - 1.7) * share, z - back * share];
  k.cyl('steel', at(0.3), at(0.62), 0.47, 0.46, 12, { flat: true });
  // Open at the top, with its light down inside.
  k.along(at(0), at(1), (l) => {
    k.lathe('dark', [[0.4, 0], [0.37, l * 0.84], [0.48, l * 0.85], [0.5, l], [0.4, l], [0.34, l - 0.6]], 16);
    k.lathe('glow', [[0.36, l - 0.42], [0.2, l - 0.62], [0, l - 0.66]], 16);
  });
  k.flame(at(1.03), [0.06, 0.5, -0.86], 0.42);
}

/** An open frame of posts and hoops, with a strapped load in the front of it. */
function cargo(k: Kit): void {
  for (const z of [-2.35, -4.2, -6.05, -7.75]) {
    k.both(() => {
      k.hull('base', B(0.32, 3.1, 0.4, { x: 2.35, y: -0.5, z }), 0.05, { a: 0 });
      k.hull('steel', B(0.4, 0.34, 0.5, { x: 2.35, y: -0.42, z }), 0.04, { a: 0 });
      k.hull('base', [[2.5, 2.3, z - 0.2], [2.5, 2.3, z + 0.2], [2.2, 2.3, z - 0.2], [2.2, 2.3, z + 0.2], [1.7, 3.0, z - 0.2], [1.7, 3.0, z + 0.2], [1.6, 2.72, z - 0.2], [1.6, 2.72, z + 0.2]], 0.04, { a: 0 });
    });
    k.hull('base', B(3.5, 0.3, 0.4, { y: 2.72, z }), 0.05, { a: 0 });
  }
  k.both(() => {
    for (const y of [0.7, 1.7]) k.cyl('steel', [2.44, y, -2.2], [2.44, y, -7.9], 0.09, 0.09, 8);
    k.hull('light', B(0.24, 0.24, 5.8, { x: 1.68, y: 2.94, z: -5.05 }), 0.04, { a: 0 });
  });
  // The load: a long chest under two straps, and drums behind it.
  const chest = k.hull('base', B(3.6, 2.5, 2.9, { y: -0.45, z: -4.0, tw: 0.94 }), 0.09, { plain: true, b: false });
  k.decal(chest, [0, 1, 0], '40 T', 1.5, 0.75, { up: [1, 0, 0], y: 0.6 });
  for (const z of [-3.2, -4.8]) {
    k.hull('dark', B(3.76, 2.62, 0.26, { y: -0.45, z, tw: 0.95 }), 0.03, { a: 0 });
    k.hull('steel', B(0.5, 0.12, 0.4, { x: 0.9, y: 2.16, z }), 0.03, { a: 0 });
  }
  for (const x of [-1.15, 0, 1.15]) {
    k.cyl('dark', [x, -0.45, -6.35], [x, 1.35 + (x > 0 ? 0.3 : 0), -6.35], 0.54, 0.54, 14);
    k.cyl('steel', [x, 0.3, -6.35], [x, 0.42, -6.35], 0.58, 0.58, 14);
  }
}

/** The winch, its hook and a tow bar folded up against the tail. */
function tow(k: Kit): void {
  k.hull('base', B(4.4, 1.1, 0.7, { y: -1.7, z: -7.75, sz: 0.1 }), 0.07, { b: false });
  k.cyl('steel', [-1.2, -0.1, -7.6], [1.2, -0.1, -7.6], 0.5, 0.5, 14);
  k.both(() => {
    k.cyl('dark', [1.1, -0.1, -7.6], [1.36, -0.1, -7.6], 0.74, 0.74, 14);
    // The bar's two legs, which meet in an eye at the top.
    k.hull('base', [[1.5, -0.9, -8.1], [1.2, -0.9, -8.1], [1.5, -0.9, -8.35], [1.2, -0.9, -8.35], [0.34, 1.9, -8.0], [0.06, 1.9, -8.0], [0.34, 1.9, -8.2], [0.06, 1.9, -8.2]], 0.05, { a: 0 });
    k.hull('glow', B(0.6, 0.2, 0.06, { x: 1.75, y: -1.25, z: -8.12 }), 0.01, { a: 0 });
    k.tube('dark', [[1.9, -1.2, -8.0], [1.7, -2.1, -8.2], [1.2, -2.3, -8.2], [0.8, -1.5, -8.1]], 0.1, 0.22);
  });
  k.hull('accent', B(1.6, 0.26, 0.2, { y: 0.3, z: -8.16 }), 0.03, { a: 0 });
  k.at([0, 2.1, -8.1], [Math.PI / 2, 0, 0], () => k.lathe('steel', [[0.2, -0.14], [0.4, -0.14], [0.4, 0.14], [0.2, 0.14], [0.2, -0.14]], 14));
  k.hull('steel', [[0.2, -1.7, -8.0], [-0.2, -1.7, -8.0], [0.2, -2.2, -8.5], [-0.2, -2.2, -8.5], [0.14, -1.9, -8.6], [-0.14, -1.9, -8.6]], 0.05, { a: 0 });
}

export const drover: MachineModel = {
  body: { seeds: { main: 7101, sub: 7151, recoil: 7181 }, form: body, cell: 0.16 },
  height: 4,
  legs: null,
  wheels: droverWheels,
  lean: 0.12,
};
