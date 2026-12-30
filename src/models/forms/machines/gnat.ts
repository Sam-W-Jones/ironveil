import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';

/**
 * The Gnat: an eye with three fans round it and a sting under its chin. The
 * fans make a triangle that points back, so a swarm of them still shows which
 * way each one looks.
 */
const body: PartForm = (k) => {
  k.hull(
    'base',
    S([
      [0.24, -0.1, 1.0], [0.46, 0.1, 0.62], [0.52, -0.12, 0.1], [0.4, 0.44, 0.2], [0.2, 0.52, -0.3],
      [0.24, -0.02, -0.85], [0.26, -0.36, 0.3],
    ]),
    0.035,
    { a: 0.2, b: false },
  );
  // The eye looks up as much as ahead, so that it can be seen from above.
  k.along([0, 0.2, 0.55], [0, 0.6, 0.95], () => {
    k.lathe('dark', [[0.36, -0.1], [0.38, 0.12], [0.33, 0.18], [0.27, 0.1]], 14);
    k.lathe('dark', [[0.27, 0.1], [0.2, 0.17]], 12, { v: 0.6 });
    k.lathe('eye', [[0.2, 0.17], [0.12, 0.23], [0, 0.25]], 12);
  });
  k.hull(
    'accent',
    S([
      [0.04, 0.5, -0.1], [0.05, 0.46, -0.5], [0.02, 0.98, -0.62], [0.02, 0.86, -0.86],
    ]),
    0.015,
    { a: 0 },
  );
  // The sting, and two feelers.
  k.hull('dark', B(0.24, 0.24, 0.6, { y: -0.44, z: 0.45 }), 0.03, { a: 0 });
  k.cyl('steel', [0, -0.32, 0.7], [0, -0.32, 1.55], 0.07, 0.05, 8);
  k.muzzle([0, -0.32, 1.58], [0, 0, 1], 0.6);
  k.both(() => {
    k.cyl('steel', [0.3, 0.1, 0.8], [0.62, 0.3, 1.5], 0.035, 0.015, 5);
    k.hull('dark', B(0.6, 0.12, 0.2, { x: 0.68, z: 0.1 }), 0.02, { a: 0 });
    k.at([1.12, 0.06, 0.12], [0, 0, -0.16], () => fan(k, 0.62));
  });
  k.hull('dark', B(0.18, 0.12, 0.5, { z: -0.9 }), 0.02, { a: 0 });
  k.at([0, 0.08, -1.28], [-0.16, 0, 0], () => fan(k, 0.5));
};

/** A fan in its duct, `r` to the outside. */
function fan(k: Kit, r: number): void {
  k.lathe(
    'light',
    [
      [r * 0.92, -0.18], [r, -0.1], [r, 0.12], [r * 0.93, 0.18], [r * 0.82, 0.14], [r * 0.8, -0.14],
      [r * 0.92, -0.18],
    ],
    14,
  );
  k.lathe('dark', [[0.12, -0.1], [0.12, 0.08], [0, 0.14]], 8);
  for (let i = 0; i < 4; i++) {
    k.at([0, 0, 0], [0, (i / 4) * Math.PI * 2 + 0.4, 0], () =>
      k.at([r * 0.46, 0, 0], [0.5, 0, 0], () =>
        k.hull('steel', B(r * 0.72, 0.025, 0.17), 0.006, { a: 0 }),
      ),
    );
  }
}

export const gnat: MachineModel = {
  body: { seeds: { main: 5101, sub: 5151, recoil: 5181 }, form: body },
  height: 5.4,
  legs: null,
};
