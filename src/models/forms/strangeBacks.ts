import type { Kit } from '../kit';
import type { PartForm } from '../part';
import { B, S } from '../shapes';
import { ball, hoop } from './strangeArms';

/** The strange back parts. Each hangs on the back at the origin and faces -z. */

/** The two small thrusters every one of them has, for the dash. */
const jets = (k: Kit): void => {
  k.both(() => k.at([0.34, -0.5, -0.3], [-Math.PI / 2 - 0.35, 0, 0], () => k.nozzle(0.2, 0.46, 12)));
};

/** Opposite number: two tall leaves on one hinge, alike but that one is pale and one is dark. */
export const oppositeNumber: PartForm = (k) => {
  k.hull(
    'light',
    S([
      [0.3, -0.6, 0], [0.34, 0.6, 0], [0.22, -0.5, -0.4], [0.24, 0.5, -0.4],
    ]),
    0.04,
  );
  jets(k);
  k.cyl('steel', [0, -1.1, -0.42], [0, 2.35, -0.42], 0.11, 0.11, 16);
  for (const y of [-0.9, 0.55, 2.0])
    k.joint([-0.16, y, -0.42], [0.16, y, -0.42], 0.18);
  for (const side of [1, -1] as const) {
    k.at([0, 0, -0.44], [0, side * 0.5, 0], () => {
      k.hull(
        side > 0 ? 'light' : 'dark',
        [
          [side * 0.14, -1.2, -0.06], [side * 0.14, -1.2, 0.06], [side * 0.14, 2.5, -0.06],
          [side * 0.14, 2.5, 0.06], [side * 1.7, -0.7, -0.05], [side * 1.7, -0.7, 0.05],
          [side * 1.7, 2.2, -0.05], [side * 1.7, 2.2, 0.05], [side * 1.4, 2.7, 0],
          [side * 1.4, -1.2, 0],
        ],
        0.03,
        { a: 0.06 },
      );
      k.hull(
        side > 0 ? 'accent' : 'steel',
        B(1.0, 2.3, 0.05, { x: side * 0.86, y: -0.5, z: -0.09, tw: 0.86 }),
        0.02,
        { a: 0 },
      );
      k.hull('glow', B(0.05, 2.8, 0.05, { x: side * 0.24, y: -0.8, z: -0.1 }), 0.006, { a: 0 });
    });
  }
};

/** Exchange: a beam on a mast, with a weight at each end and neither like the other. */
export const exchange: PartForm = (k, sub) => {
  k.hull(
    'light',
    S([
      [0.34, -0.7, 0], [0.38, 0.6, 0], [0.24, -0.6, -0.5], [0.28, 0.5, -0.56], [0.16, 0.9, -0.3],
    ]),
    0.05,
  );
  jets(k);
  // It leans back, so that the beam turns clear of the head and of what is on the shoulders.
  k.cyl('dark', [0, 0.4, -0.3], [0, 1.5, -1.35], 0.2, 0.15, 18);
  k.both(() => k.piston([0.26, 0.4, -0.3], [0.12, 1.4, -1.27], 0.05));
  sub('spin', [0, 1.72, -1.4], (k) => {
    k.lathe(
      'light',
      [
        [0, -0.24], [0.26, -0.24], [0.34, -0.12], [0.34, 0.12], [0.24, 0.24], [0, 0.24],
      ],
      10,
      { flat: true },
    );
    k.hull('dark', B(1.9, 0.14, 0.2, { tw: 0.96, td: 0.6 }), 0.03, { a: 0 });
    k.at([1.1, 0, 0], 0, () => {
      ball(k, 'light', 0.38);
      hoop(k, 'glow', 0.4, 0.025);
    });
    k.at([-1.1, 0, 0], [0, 0.5, 0], () => {
      k.hull('accent', B(0.58, 0.58, 0.58), 0.05, { a: 0 });
      k.hull('glow', B(0.62, 0.06, 0.62), 0.006, { a: 0 });
    });
  });
};
