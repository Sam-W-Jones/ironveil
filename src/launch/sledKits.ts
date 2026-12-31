import type { Baked } from '../models/bake';
import type { Point } from '../models/hull';
import type { Kit } from '../models/kit';
import { B } from '../models/shapes';
import { draw, plain, RAIL, slab } from './railKits';

/** What holds the mech and goes with it: the sled, its clamps, and the cradle that lowers it. */

/** What a sled is built for: how far to each side its load stands, and how far before and behind the middle. */
export interface Load {
  readonly half: number;
  readonly front: number;
  readonly back: number;
}

/** The sled, its deck at y = 0: shoes on both rails, a deck as large as its load, a wedge behind it and its number on both flanks. */
export const sled = ({ half, front, back }: Load, number: number): Baked =>
  draw(39, (kit) => {
    const w = Math.max(half + 1.3, RAIL.x + 1.1);
    const f = Math.max(front + 1.6, 3.4);
    const b = Math.max(back + 1.6, 3.4);
    const middle = (f - b) / 2;
    const flanks = kit.hull('base', slab(2 * w, 0.72, f + b, 0, -0.72, middle), 0.09, { a: 0.7 });
    kit.decal(flanks, [1, 0, 0], String(number).padStart(2, '0'), 1.1, 0.55);
    kit.hull('dark', slab(2 * w - 1.6, 0.06, f + b - 1.6, 0, 0, middle), 0.02, plain);
    // The nose, cut back like a plough, and the wedge the shot takes hold of.
    kit.hull(
      'base',
      B(2 * w - 0.8, 1.2, 1.6, { y: -1.1, z: f + 0.5, tw: 0.92, td: 0.3, sz: -0.5 }),
      0.09,
      { a: 0.6 },
    );
    kit.hull('accent', slab(2 * w - 2, 0.05, 0.5, 0, 0, f - 0.55), 0.01, plain);
    kit.hull(
      'base',
      B(2 * w - 1.6, 1.05, 1.5, { y: -0.6, z: -b - 0.2, tw: 0.8, td: 0.4, sz: -0.3 }),
      0.1,
      { a: 0.6 },
    );
    kit.both((side) => {
      for (const z of [f - 1.3, middle, -b + 1.3]) {
        kit.hull('steel', slab(1.7, 0.95, 1.9, side * RAIL.x, RAIL.top - 0.32, z), 0.08, {
          a: 0.6,
        });
        kit.hull(
          'dark',
          slab(0.4, 0.6, 1.4, side * (RAIL.x + 0.95), RAIL.top - 0.5, z),
          0.05,
          plain,
        );
      }
      kit.piston([side * (w - 0.5), -0.3, -b + 0.8], [side * (w - 0.5), 0.5, -b - 0.4], 0.12);
      kit.cyl(
        'steel',
        [side * (w + 0.05), -0.36, -b + 0.6],
        [side * (w + 0.05), -0.36, f - 0.6],
        0.11,
        0.11,
        10,
      );
    });
  });

/** One claw of a clamp: it turns about z at the origin and closes toward -x, over whatever stands there. */
export const claw = (): Baked =>
  draw(40, (whole) => whole.at([0, 0, 0], 0, () => drawClaw(whole), 1.7));

const drawClaw = (kit: Kit): void => {
  kit.joint([0, 0, -0.62], [0, 0, 0.62], 0.36);
  kit.hull(
    'base',
    [
      ...([-0.42, 0.42] as const).flatMap((z): Point[] => [
        [0.3, -0.2, z],
        [0.42, 0.7, z],
        [-0.1, 1.24, z],
        [-0.95, 1.3, z],
        [-1.0, 0.98, z],
        [-0.24, 0.62, z],
      ]),
    ],
    0.07,
    { a: 0.3 },
  );
  kit.hull(
    'steel',
    [
      ...([-0.34, 0.34] as const).flatMap((z): Point[] => [
        [-0.8, 1.22, z],
        [-0.72, 0.96, z],
        [-1.5, 0.66, z],
        [-1.44, 0.96, z],
      ]),
    ],
    0.04,
    plain,
  );
  kit.hull('accent', slab(0.5, 0.06, 0.6, -0.5, 1.28, 0), 0.01, plain);
  kit.piston([0.7, -0.1, 0], [0.3, 0.75, 0], 0.13);
};

/** What lowers the mech: a beam behind its back with two arms under its shoulders, on a mast that goes up into the dark. */
export const cradle = (half: number): Baked =>
  draw(41, (kit) => {
    kit.hull('base', slab(2 * half + 1.6, 1.5, 1.3, 0, -0.75, -1.2), 0.1, { a: 0.5 });
    kit.both((side) => {
      kit.hull('steel', slab(0.55, 0.6, 4.2, side * half, -0.5, 0.9), 0.07, plain);
      kit.hull('dark', slab(0.8, 0.3, 1.6, side * half, 0.1, 1.9), 0.05, plain);
      kit.piston([side * (half + 0.5), 0.4, -1.4], [side * 0.9, 4.6, -1.9], 0.17);
    });
    kit.hull('base', slab(1.9, 34, 1.5, 0, 0.6, -2.1), 0.09, { a: 2.4 });
    for (let i = 0; i < 12; i++)
      kit.hull('dark', slab(2.2, 0.35, 1.7, 0, 2.4 + i * 2.7, -2.1), 0.05, plain);
  });
