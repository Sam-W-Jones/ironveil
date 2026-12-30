import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';
import { gatekeeperGuns, gatekeeperRadar } from './gatekeeperGuns';
import { gatekeeperLegs } from './gatekeeperLegs';

/**
 * The Gatekeeper, the first sector's boss: a gatehouse on four legs. A
 * portcullis hangs from its prow, a bridge stands on its back, and an array
 * of cannon rides on each flank. Its guns are in gatekeeperGuns.ts and its
 * legs in gatekeeperLegs.ts.
 */
const body: PartForm = (k, sub) => {
  k.hull('dark', B(4.6, 1.6, 7.6, { y: -2.1, z: -0.2, tw: 1.1 }), 0.1, { a: 0 });
  // The hull: long, flat-sided and high at the back.
  k.hull(
    'base',
    S([
      [1.7, -1.3, 4.4], [2.6, -0.9, 3.7], [2.9, 0.4, 2.9], [2.0, 1.2, 3.4], [3.0, -1.0, -3.0], [3.0, 0.8, -3.3],
      [2.2, 1.8, -3.0], [2.2, 1.9, 1.2], [1.9, -1.4, -4.2], [2.0, 0.9, -4.4],
    ]),
    0.12,
    { b: false },
  );
  k.hull(
    'plate',
    S([
      [1.7, 1.22, 3.42], [1.9, 1.9, 1.1], [1.1, 2.12, 0.6], [1.0, 1.4, 3.7], [1.8, 1.3, 0.8], [1.2, 1.0, 3.4],
    ]),
    0.07,
    { b: false },
  );
  prow(k);
  bridge(k);
  engines(k);
  k.both(() => {
    // Skirts along each side, and what runs between them and the legs.
    for (const z of [1.75, 0, -1.75]) {
      k.hull('base', B(0.34, 1.5, 1.6, { x: 3.12, y: -1.5, z, td: 0.86, sx: -0.12 }), 0.07, { b: false });
    }
    k.hull('accent', [[3.02, 0.35, 1.2], [3.1, -0.05, 1.3], [3.06, 0.35, -1.2], [3.14, -0.05, -1.3], [2.8, 0.2, 1.2], [2.8, 0.2, -1.2]], 0.04, { a: 0 });
    for (const z of [3.0, -3.0]) k.joint([2.2, -1.1, z], [3.1, -1.1, z], 0.95);
    k.tube('dark', [[2.3, 1.2, 2.5], [2.9, 1.3, 2.9], [3.1, 0.4, 3.3], [2.8, -0.6, 3.5]], 0.16, 0.19);
    k.tube('dark', [[2.4, 0.9, -3.6], [3.1, 0.6, -3.9], [3.1, -0.4, -3.8], [2.6, -1.0, -3.6]], 0.17, 0.19);
  });
  // The arrays share an axle through the hull, so they tip together.
  k.cyl('dark', [-3.1, 1.5, 0.2], [3.1, 1.5, 0.2], 0.5, 0.5, 20);
  sub('aim', [0, 1.5, 0.2], gatekeeperGuns.cradle);
  sub.recoil(gatekeeperGuns.barrels);
  sub('dish', [0, 4.75, -2.2], gatekeeperRadar);
};

/** The prow: a brow over a jaw, with a portcullis between them. */
function prow(k: Kit): void {
  k.hull(
    'plate',
    S([
      [1.2, 1.25, 3.4], [2.3, 0.7, 3.4], [0.8, 0.0, 6.5], [2.1, -0.35, 5.5], [0.8, -0.75, 6.4], [2.15, -1.0, 5.3],
      [2.4, -0.6, 3.4],
    ]),
    0.09,
    { b: false },
  );
  k.hull('steel', S([[0.12, 0.7, 5.1], [0.2, 0.1, 6.72], [0.16, -0.9, 6.7], [0.2, -0.6, 6.2], [0.16, 0.5, 4.8]]), 0.05, { a: 0 });
  k.hull('dark', S([[1.8, -0.7, 5.3], [0.7, -0.7, 6.1], [1.8, -2.6, 4.6], [0.7, -2.6, 5.4], [1.8, -1.2, 3.6]]), 0.06, { a: 0, v: 0.7 });
  // Seven bars, each to its own point.
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.55;
    const z = 6.32 - Math.abs(i) * 0.4;
    k.hull('steel', [...B(0.26, 2.3, 0.3, { x, y: -3.0, z: z - 0.42, sz: 0.3 }), [x, -3.6, z - 0.5]], 0.04, { a: 0 });
  }
  k.hull('light', S([[1.95, -1.9, 5.05], [0.6, -1.9, 6.02], [1.95, -2.2, 4.95], [0.6, -2.2, 5.92], [1.9, -2.0, 4.7], [0.6, -2.0, 5.6]]), 0.05, { a: 0 });
  k.both(() => {
    // Jaws outside the gate, each with an eye over it.
    k.hull(
      'base',
      [
        [2.0, -0.9, 5.45], [2.65, -0.7, 4.3], [2.0, -2.9, 5.1], [2.7, -2.6, 4.2], [1.9, -0.9, 3.8], [1.9, -2.7, 3.8],
        [2.5, -0.9, 3.5], [2.5, -2.4, 3.5],
      ],
      0.08,
      { b: false },
    );
    k.hull('eye', [[1.0, 0.3, 5.8], [1.85, 0.17, 5.2], [1.85, 0.28, 4.95], [1.0, 0.44, 5.5], [1.4, 0.0, 5.0]], 0.015, { a: 0 });
    k.hull('accent', [[2.32, -1.1, 5.1], [2.7, -1.0, 4.4], [2.3, -2.4, 4.95], [2.72, -2.2, 4.35], [2.2, -1.6, 4.6]], 0.04, { a: 0 });
    k.piston([2.35, -0.9, 3.2], [2.3, -2.4, 4.0], 0.16);
  });
}

/** The command block, with its window across the front. */
function bridge(k: Kit): void {
  k.hull('dark', B(3.0, 0.5, 3.6, { y: 1.7, z: -1.9 }), 0.06, { a: 0 });
  k.hull(
    'base',
    S([
      [1.3, 2.1, -0.2], [1.5, 2.1, -3.4], [1.2, 3.0, 0.0], [1.4, 3.1, -3.4], [0.9, 3.9, -0.7], [1.0, 4.0, -3.0],
    ]),
    0.09,
    { b: false },
  );
  k.hull('plate', S([[0.8, 3.86, -0.65], [0.86, 3.96, -2.95], [0.66, 4.2, -0.95], [0.7, 4.3, -2.8]]), 0.06, { b: false });
  // On the slope of its front, so that the light shows from above.
  k.both(() => {
    k.hull('eye', [[0.92, 3.22, -0.04], [0.86, 3.46, -0.25], [0.1, 3.22, -0.02], [0.1, 3.46, -0.23], [0.5, 3.1, -0.6]], 0.02, { a: 0 });
  });
  k.both(() => k.hull('light', [[1.04, 3.0, 0.12], [1.24, 3.0, 0.06], [0.88, 3.74, -0.4], [1.08, 3.7, -0.46], [1.0, 3.0, -0.6], [1.3, 3.0, -0.6]], 0.04, { a: 0 }));
  k.cyl('steel', [0, 4.2, -2.2], [0, 4.7, -2.2], 0.3, 0.22, 16);
  k.both(() => {
    k.at([1.46, 2.7, -2.2], [0, Math.PI / 2, 0], () => k.vent(1.3, 0.5, 4));
    k.hull('accent', [[1.32, 3.1, -0.5], [1.4, 2.4, -0.4], [1.42, 3.1, -1.4], [1.52, 2.4, -1.4], [1.1, 2.8, -0.6], [1.1, 2.8, -1.3]], 0.04, { a: 0 });
    // A rail and a mast each side.
    k.tube('steel', [[1.6, 2.2, 0.1], [1.75, 2.75, 0.1], [1.9, 2.75, -1.9], [1.85, 2.2, -3.3]], 0.05, 0.4);
    k.cyl('steel', [1.15, 3.8, -2.9], [1.5, 6.0, -3.5], 0.06, 0.025, 6);
  });
}

/** Four stacks and a grille behind. */
function engines(k: Kit): void {
  k.hull('light', S([[1.7, -0.9, -4.1], [1.8, 1.2, -4.1], [1.4, -0.7, -5.0], [1.5, 0.9, -4.9]]), 0.08, { b: false });
  k.at([0, 0.1, -5.0], [0.06, Math.PI, 0], () => k.vent(2.2, 1.2, 7));
  k.both(() => {
    for (const [x, z, top] of [[2.0, -3.4, 4.2], [2.5, -2.5, 3.6]] as const) {
      k.cyl('dark', [x, 1.0, z], [x + 0.35, top, z - 0.7], 0.42, 0.36, 18);
      k.cyl('steel', [x + 0.3, top - 0.45, z - 0.58], [x + 0.37, top + 0.05, z - 0.72], 0.46, 0.44, 18);
      k.cyl('glow', [x + 0.37, top + 0.04, z - 0.72], [x + 0.38, top + 0.08, z - 0.73], 0.28, 0.28, 12);
    }
    k.hull('glow', B(0.06, 0.16, 2.6, { x: 2.98, y: 0.62, z: -0.9 }), 0.01, { a: 0 });
  });
}

export const gatekeeper: MachineModel = {
  body: { seeds: { main: 6601, sub: 6651, recoil: 6681 }, form: body, cell: 0.16 },
  height: 7.4,
  legs: gatekeeperLegs,
};
