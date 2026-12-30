import type { PartForm } from '../part';
import { B, oct, P, S } from '../shapes';
import { drawHook } from './loose';

/** Pile Driver: a square block of a housing round one thick ram, which draws back and is let go. */
export const pileDriver: PartForm = (k, sub) => {
  k.hull('dark', B(0.24, 0.5, 0.32, { y: -0.72, z: 0.1 }), 0.03, { a: 0 });
  // The housing is open behind, where the ram comes out as it is drawn back.
  k.both(() => {
    k.hull(
      'light',
      [
        [0.34, -0.46, -0.9], [0.52, -0.3, -0.9], [0.34, 0.5, -0.9], [0.5, 0.34, -0.9],
        [0.34, -0.5, 1.1], [0.54, -0.34, 1.1], [0.34, 0.54, 1.1], [0.54, 0.38, 1.1],
      ],
      0.05,
    );
    k.piston([0.5, 0.42, -0.6], [0.44, 0.42, 1.6], 0.07);
    k.hull('glow', B(0.03, 0.09, 1.2, { x: 0.55, z: 0.1 }), 0.006, { a: 0 });
  });
  k.hull('accent', S([[0.36, 0.5, -0.6], [0.3, 0.66, -0.4], [0.3, 0.66, 0.7], [0.36, 0.52, 0.95]]), 0.03, { a: 0.1 });
  k.hull('dark', B(0.7, 0.14, 1.7, { y: -0.52, z: 0.1 }), 0.03, { a: 0 });
  // The collar the ram runs through.
  k.hull('accent', P(oct(0.6, 0.56, 0.2), 1.1, 1.5, 0.92), 0.04, { a: 0.1 });
  sub('aim', [0, 0, 0], () => undefined);
  sub.recoil((ram) => {
    ram.cyl('steel', [0, 0, -1.1], [0, 0, 2.3], 0.24, 0.24, 14);
    for (let i = 0; i < 5; i++) {
      ram.cyl('dark', [0, 0, -0.9 + i * 0.34], [0, 0, -0.8 + i * 0.34], 0.27, 0.27, 14);
    }
    ram.hull('light', P(oct(0.4, 0.4, 0.14), 2.0, 2.5, 0.9), 0.04, { a: 0 });
    ram.along([0, 0, 2.45], [0, 0, 3.5], () =>
      ram.lathe('steel', [[0.34, 0], [0.32, 0.2], [0.09, 0.95], [0, 1.0]], 4, { flat: true, ph: 0.5 }),
    );
    ram.cyl('glow', [0, 0, 2.44], [0, 0, 2.52], 0.37, 0.37, 8);
    ram.muzzle([0, 0, 3.3], [0, 0, 1], 1.2);
  });
};

/** Grapple: a launching tube beside a wide drum of line, with the claw at its mouth. */
export const grapple: PartForm = (k, sub) => {
  k.hull('dark', B(0.2, 0.5, 0.26, { y: -0.52 }), 0.03, { a: 0 });
  k.hull(
    'light',
    S([
      [0.24, -0.2, -0.7], [0.28, 0.24, -0.7], [0.24, 0.32, 0.5], [0.22, -0.24, 0.6], [0.14, 0.4, -0.2],
    ]),
    0.05,
  );
  k.cyl('dark', [0, 0.04, 0.5], [0, 0.04, 1.5], 0.2, 0.2, 14);
  k.along([0, 0.04, 1.3], [0, 0.04, 2], () =>
    k.lathe('light', [[0.2, 0], [0.32, 0.06], [0.42, 0.42], [0.4, 0.5], [0.24, 0.3]], 8, {
      flat: true,
      ph: 0.5,
    }),
  );
  // The drum, on the outer side.
  k.at([0.36, 0.1, -0.12], [0, 0, -Math.PI / 2], () => {
    k.cyl('accent', [0, -0.12, 0], [0, -0.02, 0], 0.5, 0.5, 10);
    for (let i = 0; i < 4; i++) {
      k.cyl('steel', [0, i * 0.075, 0], [0, i * 0.075 + 0.05, 0], 0.4, 0.4, 20);
    }
    k.cyl('accent', [0, 0.3, 0], [0, 0.4, 0], 0.5, 0.46, 10);
    k.cyl('glow', [0, 0.39, 0], [0, 0.42, 0], 0.18, 0.18, 12);
  });
  k.tube('steel', [[0.5, 0.44, 0], [0.36, 0.34, 0.6], [0.1, 0.12, 1.1]], 0.035);
  k.hull('accent', S([[0.06, 0.3, -0.5], [0.07, 0.36, 0.4], [0.03, 0.62, -0.1], [0.04, 0.4, 0.8]]), 0.02, { a: 0 });
  k.muzzle([0, 0.04, 2.2], [0, 0, 1], 0.7);
  sub('load', [0, 0.04, 1.95], (claw) => drawHook(claw));
};
