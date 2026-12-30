import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';
import { arc, circle, TAU } from './round';

/**
 * The Warden: a core in the middle of a broken ring, both in the air. The
 * ring is what shields the others: it turns, tipped toward whoever it faces,
 * and its three emitters light while it works.
 */
const body: PartForm = (k, sub) => {
  // A spindle, pointed at both ends.
  k.hull('base', [...circle(6, 0.95, 0.1), ...circle(6, 0.55, 0.95), ...circle(6, 1.0, -0.1)], 0.05, { b: false });
  k.hull('base', [...circle(6, 0.95, -0.12), ...circle(6, 0.3, -1.35)], 0.05, { b: false });
  k.lathe('dark', [[0.98, -0.12], [1.04, -0.04], [1.04, 0.04], [0.98, 0.12]], 24);
  k.cyl('dark', [0, 0.9, 0], [0, 1.3, 0], 0.34, 0.26, 14);
  k.lathe('glow', [[0.27, 1.3], [0.32, 1.38], [0.27, 1.46]], 18);
  k.cyl('steel', [0, 1.4, 0], [0, 2.3, 0], 0.06, 0.02, 8);
  k.cyl('steel', [0, -1.3, 0], [0, -1.9, 0], 0.1, 0.02, 8);
  // Its eye looks ahead and up.
  k.along([0, 0.3, 0.55], [0, 0.72, 1.1], () => {
    k.lathe('dark', [[0.44, 0], [0.46, 0.24], [0.4, 0.32], [0.33, 0.24]], 18);
    k.lathe('glow', [[0.33, 0.24], [0.22, 0.28]], 16);
    k.lathe('eye', [[0.22, 0.28], [0.12, 0.33], [0, 0.35]], 14);
  });
  // A gun under the eye, and three plates like a collar behind it.
  k.cyl('dark', [0, -0.35, 0.7], [0, -0.35, 1.25], 0.17, 0.15, 12);
  k.cyl('steel', [0, -0.35, 1.2], [0, -0.35, 1.6], 0.08, 0.07, 10);
  k.muzzle([0, -0.35, 1.64], [0, 0, 1], 0.7);
  for (const angle of [Math.PI, Math.PI - 1.15, Math.PI + 1.15]) {
    k.at([0, 0, 0], [0, angle, 0], () =>
      k.hull('light', S([[0.3, 0.2, 0.86], [0.34, 0.75, 0.75], [0.2, 1.5, 1.0], [0.3, 0.3, 1.1], [0.16, 1.4, 1.16]]), 0.03, { a: 0.14, b: false }),
    );
  }
  sub('spin', [0, -0.1, 0], ring, [0.17, 0, 0]);
};

/** Three arcs with an emitter in each gap, held to a collar round the core by a strut each. */
const ring = (k: Kit): void => {
  k.lathe('steel', [[1.12, -0.1], [1.22, -0.06], [1.22, 0.06], [1.12, 0.1], [1.12, -0.1]], 24);
  for (let i = 0; i < 3; i++) {
    const at = ((i + 0.5) / 3) * TAU;
    for (const side of [-0.52, 0, 0.52]) {
      arc(k, 'dark', { from: 2.05, to: 2.4, low: -0.16, high: 0.16, at: at + side, half: 0.3 }, 0.03, { a: 0 });
      arc(k, side === 0 ? 'plate' : 'base', { from: 1.95, to: 2.5, low: -0.24, high: 0.24, at: at + side, half: 0.25, bevel: 0.1 }, 0.04, { b: false });
    }
    k.at([0, 0, 0], [0, (i / 3) * TAU, 0], () => emitter(k));
  }
};

/** Along +z, across a gap in the ring. */
function emitter(k: Kit): void {
  k.hull('dark', B(0.16, 0.16, 1.0, { z: 1.65 }), 0.03, { a: 0 });
  k.hull('light', S([[0.36, -0.3, 1.95], [0.36, 0.3, 1.95], [0.3, -0.26, 2.55], [0.3, 0.26, 2.55]]), 0.05, { a: 0 });
  k.both(() => k.hull('accent', [[0.12, 0.2, 2.35], [0.34, 0.18, 2.3], [0.14, -0.2, 2.35], [0.34, -0.18, 2.3], [0.3, 0.1, 3.0], [0.2, 0.1, 3.05], [0.3, -0.1, 3.0], [0.2, -0.1, 3.05]], 0.02, { a: 0 }));
  k.along([0, 0, 2.5], [0, 0, 3], () => k.lathe('glow', [[0.12, 0], [0.15, 0.1], [0.08, 0.28], [0, 0.3]], 12));
  k.at([0, 0.28, 2.25], 0, () => k.lathe('glow', [[0.2, 0], [0.2, 0.06], [0, 0.09]], 12));
}

export const warden: MachineModel = {
  body: { seeds: { main: 6401, sub: 6451, recoil: 6481 }, form: body },
  height: 5.6,
  legs: null,
};
