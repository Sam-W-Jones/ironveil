import type { Kit } from '../../kit';
import { B, S } from '../../shapes';
import { TAU } from './round';

/**
 * What tells the Twain's two bodies apart from above, whichever way they
 * face: a hoop for one and a bar for the other. Each stands on the pack
 * behind the head, and has a line of `accent` along the top, which can carry a
 * light of its own: see `lit` in enemySchemas.ts.
 */

/** How high they stand, and how far behind the middle. */
const HIGH = 4.35;
const BACK = -0.75;
/** They tip forward a little, so that their tops face up as it leans into its walk. */
const TIP = -0.16;

/** The hoop round its head, held on three struts. */
export function twainHoop(k: Kit): void {
  const r = 2.45;
  k.at([0, HIGH, BACK + 0.35], [TIP, 0, 0], () => {
    k.lathe('plate', [[r - 0.26, -0.12], [r + 0.2, -0.14], [r + 0.3, 0], [r + 0.2, 0.16], [r - 0.26, 0.14], [r - 0.32, 0], [r - 0.26, -0.12]], 16, { flat: true, ph: 0.5 });
    k.lathe('accent', [[r + 0.08, 0.13], [r + 0.06, 0.2], [r - 0.1, 0.2], [r - 0.12, 0.13]], 32);
    for (let i = 0; i < 4; i++) {
      k.at([0, 0, 0], [0, ((i + 0.5) / 4) * TAU, 0], () => {
        k.hull('dark', B(0.5, 0.42, 0.76, { y: -0.2, z: r - 0.02 }), 0.05, { a: 0 });
        k.hull('steel', B(0.16, 0.1, 0.5, { y: 0.21, z: r }), 0.02, { a: 0 });
      });
    }
  });
  k.both(() => k.tube('steel', [[0.4, 3.1, -1.0], [0.9, 3.7, -1.5], [1.55, HIGH - 0.35, -1.95]], 0.12, 0.3));
  k.hull('base', [[0.18, 3.0, -1.0], [-0.18, 3.0, -1.0], [0.12, HIGH - 0.4, -2.7], [-0.12, HIGH - 0.4, -2.7], [0.18, 3.0, -1.35], [-0.18, 3.0, -1.35], [0.12, HIGH - 0.75, -2.7], [-0.12, HIGH - 0.75, -2.7]], 0.04, { a: 0 });
}

/** The bar across its back, on a mast. */
export function twainBar(k: Kit): void {
  k.at([0, HIGH, BACK - 0.1], [TIP, 0, 0], () => {
    k.both(() => {
      k.hull('plate', [[0.42, -0.2, 0.36], [0.42, 0.2, 0.3], [0.42, -0.2, -0.36], [0.42, 0.2, -0.3], [3.5, -0.1, 0.24], [3.5, 0.12, 0.2], [3.5, -0.1, -0.24], [3.5, 0.12, -0.2]], 0.04, { b: false });
      k.hull('accent', [[0.6, 0.18, 0.09], [0.6, 0.18, -0.09], [3.4, 0.1, 0.08], [3.4, 0.1, -0.08], [0.6, 0.26, 0.07], [0.6, 0.26, -0.07], [3.4, 0.18, 0.06], [3.4, 0.18, -0.06]], 0.01, { a: 0 });
      k.hull('dark', B(0.26, 0.4, 0.62, { x: 3.6, y: -0.2 }), 0.05, { a: 0 });
      k.hull('steel', B(0.14, 0.46, 0.8, { x: 1.7, y: -0.24 }), 0.03, { a: 0 });
      k.tube('dark', [[1.7, -0.2, -0.3], [1.0, -0.6, -0.6], [0.4, -1.2, -0.3]], 0.08, 0.14);
    });
    k.hull('base', S([[0.5, -0.32, 0.45], [0.5, 0.26, 0.38], [0.5, -0.32, -0.45], [0.5, 0.26, -0.38]]), 0.06, { b: false });
    k.cyl('steel', [0, 0.2, 0], [0, 0.42, 0], 0.26, 0.2, 12);
  });
  k.cyl('dark', [0, 2.9, -0.95], [0, HIGH - 0.2, BACK - 0.12], 0.24, 0.2, 14);
  k.both(() => k.cyl('steel', [0.5, 3.1, -1.0], [1.7, HIGH - 0.2, BACK - 0.2], 0.09, 0.07, 8));
}
