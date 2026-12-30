import type { Kit } from '../../kit';
import type { MachineWheels } from '../../wheels';
import { B } from '../../shapes';
import { TAU } from './round';

const RADIUS = 1.5;
/** How many blocks of tread each side of a tyre has. */
const BLOCKS = 11;

/** A tyre with two rows of blocks, each half a step past the other, on a dished steel hub. */
const wheel = (k: Kit): void => {
  k.at([0, 0, 0], [0, 0, -Math.PI / 2], () => {
    // Its axle is the y axis here, with the outer face up.
    k.lathe('dark', [[0.7, -0.6], [1.2, -0.62], [1.36, -0.5], [1.38, 0], [1.36, 0.5], [1.2, 0.62], [0.84, 0.56]], 22, { v: 0.8 });
    k.lathe('steel', [[0.84, 0.5], [0.8, 0.62], [0.7, 0.62], [0.6, 0.3], [0.34, 0.26]], 18);
    k.lathe('base', [[0.36, 0.2], [0.36, 0.66], [0.28, 0.74], [0, 0.74]], 8, { flat: true });
    for (let i = 0; i < 6; i++) {
      k.at([0, 0, 0], [0, (i / 6) * TAU, 0], () => k.cyl('dark', [0.54, 0.24, 0], [0.54, 0.38, 0], 0.09, 0.09, 6, { flat: true }));
    }
    for (let i = 0; i < BLOCKS * 2; i++) {
      const outer = i % 2 ? 1 : -1;
      k.at([0, 0, 0], [0, (i / (BLOCKS * 2)) * TAU, 0], () =>
        k.at([1.36, outer * 0.36, 0], [outer * 0.32, 0, 0], () => k.hull('base', B(0.28, 0.62, 0.36), 0.05, { a: 0, v: 0.62 })),
      );
    }
  });
};

export const droverWheels: MachineWheels = {
  seed: 7200,
  radius: RADIUS,
  steer: 0.42,
  at: [3.6, 0.25, -3.1, -6.45].map((z) => ({ x: 3.7, z })),
  draw: wheel,
};
