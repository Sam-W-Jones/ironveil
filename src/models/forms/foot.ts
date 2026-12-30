import type { Kit } from '../kit';
import { S } from '../shapes';
import { skirtFoot, slipFoot, soleJets, type LegJets } from './legJets';

/**
 * From the ankle, `h` above the ground at the origin, down to the sole. `bulk`
 * is how wide and how long it is, and a spurred foot has a claw in front. Two
 * kinds of jets have something else in place of a boot.
 */
export const foot = (
  k: Kit,
  h: number,
  bulk: readonly [x: number, z: number],
  spurred: boolean,
  jets: LegJets,
): void => {
  if (jets === 'skirt') return skirtFoot(k, h);
  if (jets === 'slip') return slipFoot(k, h);
  const e = h / 0.8;
  k.at(
    [0, 0, 0],
    0,
    () => {
      k.hull(
        'base',
        S([
          [0.24, 0.3, 0.34], [0.36, -0.02, 0.52], [0.32, -0.42, 0.72], [0.24, 0.26, 0.1],
          [0.34, -0.3, 0.14],
        ]),
        0.035,
      );
      k.hull(
        'dark',
        S([
          [0.36, -0.16, 0.34], [0.4, -0.7, 0.5], [0.36, -0.16, -0.34], [0.4, -0.72, -0.4],
        ]),
        0.04,
        { a: 0 },
      );
      k.both(() => {
        k.hull(
          'base',
          [
            [0.03, -0.32, 0.62], [0.4, -0.36, 0.56], [0.04, -0.52, 1.16], [0.36, -0.54, 1.06],
            [0.03, -0.8, 1.36], [0.44, -0.8, 1.22], [0.03, -0.8, 0.4], [0.52, -0.8, 0.42],
            [0.5, -0.56, 0.5],
          ],
          0.035,
          { a: 0.06 },
        );
        k.hull(
          'base',
          [
            [0.38, -0.1, 0.3], [0.56, -0.4, 0.34], [0.68, -0.8, 0.42], [0.4, -0.8, 0.4],
            [0.38, -0.1, -0.24], [0.56, -0.4, -0.3], [0.68, -0.8, -0.36], [0.4, -0.8, -0.4],
          ],
          0.035,
        );
        k.hull(
          'accent',
          [
            [0.08, -0.5, 1.2], [0.3, -0.52, 1.12], [0.1, -0.62, 1.28], [0.32, -0.63, 1.18],
            [0.1, -0.56, 1.0], [0.3, -0.6, 0.98],
          ],
          0.015,
          { a: 0 },
        );
      });
      k.hull(
        'base',
        S([
          [0.24, -0.14, -0.36], [0.3, -0.5, -0.8], [0.3, -0.8, -1.0], [0.3, -0.8, -0.3],
          [0.24, -0.2, -0.2],
        ]),
        0.035,
      );
      if (spurred) {
        k.hull(
          'base',
          S([
            [0.08, -0.3, 1.0], [0.1, -0.8, 2.0], [0.16, -0.8, 0.9], [0.06, -0.6, 1.7],
          ]),
          0.03,
          { a: 0.08 },
        );
      }
    },
    [bulk[0], e, bulk[1]],
  );  soleJets(k, h, jets);
};
