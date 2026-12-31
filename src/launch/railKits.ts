import { bake, type Baked } from '../models/bake';
import type { Point } from '../models/hull';
import { Kit } from '../models/kit';
import { B } from '../models/shapes';

/**
 * The machine that fires the mech, each piece drawn once in a Kit as every
 * model is: the barrel's rings and the breech it opens from. Lengths are in model units, of which a mech stands
 * about eleven tall, y up, the barrel running along +z. The sled's deck is
 * at y = 0. Pieces that move are drawn at the point they move about.
 */

/** The barrel: how high its middle is over the sled's deck, how wide it is, and how far apart its rings are. */
export const BARREL = { axis: 5.4, radius: 10.6, step: 9, first: 25 } as const;
/** How far apart the two rails are from the middle, and how far below the deck their tops lie. */
export const RAIL = { x: 3.4, top: -1.35 } as const;
/** How far to the side the second pair of rails is, for the second sled. */
export const SECOND = 15.5;

const TAU = Math.PI * 2;
/** Plates without panels, which would cost much and show little so far off. */
export const plain = { a: 0 } as const;

export const draw = (seed: number, make: (kit: Kit) => void): Baked => {
  const kit = new Kit(seed);
  make(kit);
  return bake(kit);
};

/** A box with its middle at x and z, standing on `y`. */
export const slab = (w: number, h: number, d: number, x: number, y: number, z: number): Point[] =>
  B(w, h, d, { x, y, z });

/** How many blocks a ring is made of. */
const BLOCKS = 10;

/** Runs `make` at each place round a ring, x along the ring and y toward its middle, but for where the floor is. */
const round = (kit: Kit, make: (i: number) => void): void => {
  for (let i = 0; i < BLOCKS; i++) {
    const a = ((i + 0.5) / BLOCKS) * TAU;
    // The lowest two are under the floor.
    if (Math.cos(a) < -0.9) continue;
    kit.at(
      [Math.sin(a) * BARREL.radius, BARREL.axis + Math.cos(a) * BARREL.radius, 0],
      [0, 0, Math.PI - a],
      () => make(i),
    );
  }
};

/** One length of the barrel, a ring at its middle: coil housings with a bar of light each, wall between them, floor and rails. */
export const barrelLength = (): Baked =>
  draw(31, (kit) => {
    const { step } = BARREL;
    round(kit, (i) => {
      kit.hull('base', B(6.0, 2.5, 3.4, { y: -1, tw: 0.8, td: 0.82 }), 0.12, plain);
      kit.hull('dark', B(4.3, 0.24, 1.7, { y: 1.44 }), 0.05, plain);
      kit.hull('glow', B(3.7, 0.12, 0.5, { y: 1.62 }), 0.03, plain);
      kit.both((side) =>
        kit.hull('steel', slab(0.34, 0.5, 2.5, side * 2.05, 1.35, 0), 0.05, plain),
      );
      // The wall between this ring and the next, set back, with a rib and a pipe along it.
      kit.hull('dark', slab(6.6, 0.5, step, 0, -1.6, 0), 0.05, plain);
      kit.hull(
        'base',
        slab(3.4, 0.34, step - 4.4, i % 2 ? 0.7 : -0.7, -1.15, step / 2),
        0.08,
        plain,
      );
      kit.cyl(
        'steel',
        [i % 2 ? -2.4 : 2.4, -0.7, 1.4],
        [i % 2 ? -2.4 : 2.4, -0.7, step - 1.4],
        0.2,
        0.2,
        8,
      );
    });
    kit.hull('dark', slab(13.5, 0.6, step, 0, RAIL.top - 1.6, 0), 0.06, plain);
    kit.both((side) => {
      kit.hull('base', slab(1.25, 0.62, step, side * RAIL.x, RAIL.top - 1.0, 0), 0.05, plain);
      kit.hull('steel', slab(0.62, 0.4, step, side * RAIL.x, RAIL.top - 0.4, 0), 0.04, plain);
      kit.hull('base', slab(1.7, 0.9, 2.6, side * 5.6, RAIL.top - 1.0, 0), 0.08, plain);
      for (let i = 0; i < 4; i++) {
        kit.hull(
          'dark',
          slab(1.7, 0.16, 0.5, side * RAIL.x, RAIL.top - 1.0, -4.5 + i * 3),
          0.03,
          plain,
        );
      }
    });
  });

/** One leaf of the outer doors, for +x when `side` is 1: it meets the other at x = 0. */
export const outerDoor = (side: 1 | -1): Baked =>
  draw(32, (kit) => {
    const r = BARREL.radius + 2;
    kit.at([0, BARREL.axis, 0], 0, () => {
      const rim = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 6) * Math.PI;
        return [Math.sin(a) * r * side, Math.cos(a) * r] as const;
      });
      kit.hull(
        'base',
        [...rim.map(([x, y]): Point => [x, y, 0]), ...rim.map(([x, y]): Point => [x, y, 1.4])],
        0.1,
        plain,
      );
      for (let i = -2; i <= 2; i++) {
        kit.hull('dark', slab(7.6, 0.7, 0.5, side * 4.4, i * 3.6, -0.2), 0.06, plain);
      }
      kit.hull('steel', slab(0.5, r * 1.9, 0.6, side * 0.35, -r * 0.95, -0.2), 0.06, plain);
    });
  });

/** The front wall of the breech, round the mouth of the barrel, and the floor before it with its two pairs of rails. */
export const breechWall = (side: 1 | -1): Baked =>
  draw(33, (kit) => {
    const { axis, radius, first } = BARREL;
    const z = first - 7;
    kit.at([0, 0, z], 0, () => {
      // The collar: a heavy block at each of the ring's places, and a lit slot in none.
      round(kit, () => {
        kit.hull('base', B(7.4, 3.4, 3.2, { y: -2.4, tw: 0.78, td: 0.6, sz: -0.5 }), 0.14, plain);
        kit.hull('accent', B(4.2, 0.2, 0.9, { y: 1.0, z: -1.0 }), 0.04, plain);
        kit.hull('steel', B(1.1, 0.7, 0.8, { y: -0.4, z: -1.9 }), 0.08, plain);
      });
      for (const [w, h, x, y] of [
        [26, 34, radius + 14.4, -3],
        [26, 34, -radius - 14.4, -3],
        [2 * radius + 4, 14, 0, axis + radius + 1],
      ] as const) {
        kit.hull('dark', slab(w, h, 1.2, x, y, 1.2), 0.1, plain);
      }
      // Ribs on the wall, a door at the end of the second rails and pipes over it.
      for (const x of [-22, -13.4, 13.4, 22])
        kit.hull('base', slab(1.4, 27, 1.6, x, -3, 0.4), 0.1, plain);
      kit.hull('base', slab(7.4, 14, 0.8, side * SECOND, -1.4, 0.3), 0.12, plain);
      for (let i = 0; i < 4; i++)
        kit.hull('dark', slab(6.4, 0.4, 0.5, side * SECOND, 1 + i * 3, -0.1), 0.05, plain);
      for (const y of [16.5, 18]) kit.cyl('steel', [-24, y, 0], [24, y, 0], 0.32, 0.32, 10);
    });
  });

/** The breech's floor, from behind the sled to the barrel's mouth: plates, the two trenches and their rails. */
export const breechFloor = (side: 1 | -1): Baked =>
  draw(34, (kit) => {
    const long = 66;
    const z = BARREL.first - 7 - long / 2;
    const plates = (x0: number, x1: number): void => {
      const wide = x1 - x0;
      for (let i = 0; i < 6; i++) {
        const deep = long / 6;
        kit.hull(
          'base',
          slab(wide - 0.12, 0.7, deep - 0.12, (x0 + x1) / 2, -0.9, z - long / 2 + (i + 0.5) * deep),
          0.06,
          { a: 6 },
        );
      }
    };
    const inner = 5.4;
    const from = SECOND - 4.6;
    const to = SECOND + 4.6;
    kit.at(
      [0, 0, 0],
      0,
      () => {
        plates(inner, from);
        plates(to, 26);
        plates(-26, -inner);
        for (const middle of [0, SECOND]) {
          kit.hull('dark', slab(11, 0.6, long, middle, RAIL.top - 1.9, z), 0.05, plain);
          // Ties across the trench, which also keep the light of the rings from lying on it in one patch.
          for (let i = 0; i < 25; i++)
            kit.hull(
              'dark',
              slab(9.6, 0.5, 1.3, middle, RAIL.top - 1.5, z - long / 2 + 1.6 + i * 2.62),
              0.05,
              plain,
            );
          kit.both((way) => {
            const x = middle * 1 + way * RAIL.x;
            kit.hull('base', slab(1.25, 0.8, long, x, RAIL.top - 1.2, z), 0.05, plain);
            kit.hull('steel', slab(0.62, 0.4, long, x, RAIL.top - 0.4, z), 0.04, plain);
          });
        }
        kit.both((way) => {
          for (let i = 0; i < 12; i++) {
            kit.hull(
              'accent',
              slab(0.34, 0.04, 1.5, way * (inner + 0.4), -0.19, z - long / 2 + 4 + i * 5.2),
              0.01,
              plain,
            );
          }
        });
      },
      [side, 1, 1],
    );
  });

/** A gantry beside the sled: posts, a walkway with a rail, a ladder, pipes and a cabinet. Drawn for +x, facing the middle. */
export const gantry = (): Baked =>
  draw(35, (kit) => {
    for (const z of [-7, 0, 7]) {
      kit.hull('base', slab(1.1, 25, 1.3, 0, -0.4, z), 0.08, { a: 0.9 });
      kit.hull('dark', slab(2.2, 0.8, 1.7, 0, -0.3, z), 0.08, plain);
      kit.along([-0.2, 7.4, z], [-2.9, 9.4, z], (length) =>
        kit.cyl('dark', [0, 0, 0], [0, length, 0], 0.16, 0.16, 8),
      );
    }
    // Two walkways with their rails.
    for (const y of [9.4, 18.6]) {
      kit.hull('base', slab(3, 0.4, 17, -1.6, y, 0), 0.06, { a: 1.2 });
      kit.hull('accent', slab(0.12, 0.3, 17, -3.1, y + 0.05, 0), 0.02, plain);
      for (let i = 0; i < 7; i++)
        kit.cyl('steel', [-3, y + 0.4, -8 + i * 2.66], [-3, y + 1.8, -8 + i * 2.66], 0.06, 0.06, 6);
      for (const up of [1.1, 1.8])
        kit.cyl('steel', [-3, y + up, -8.4], [-3, y + up, 8.4], 0.07, 0.07, 6);
    }
    for (const y of [3.4, 14]) kit.hull('dark', slab(0.7, 0.7, 15, 0, y, 0), 0.06, plain);
    for (const x of [-0.75, -0.4])
      kit.cyl('steel', [x, 5.2 + x, -9], [x, 5.2 + x, 9], 0.16, 0.16, 10);
    kit.hull('base', slab(1.5, 4.4, 3, -0.6, 0, 3.4), 0.1, { a: 0.4 });
    kit.at([-1.4, 2.8, 3.4], [0, -Math.PI / 2, 0], () => kit.vent(1.9, 1.8, 7));
    kit.tube(
      'dark',
      [
        [-1.2, 4.2, 2.4],
        [-1.9, 2.4, 0.6],
        [-2.5, 0.1, -1.4],
        [-4.4, -0.4, -2.2],
      ],
      0.22,
      0.09,
    );
  });

/** What stands behind the mech in the breech: a buffer with two rams, and the wall it is bolted to. */
export const breechBack = (): Baked =>
  draw(36, (kit) => {
    kit.hull('dark', slab(52, 34, 1.4, 0, -4, -1), 0.1, plain);
    for (let i = -4; i <= 4; i++)
      kit.hull('base', slab(1.6, 30, 1.6, i * 5.6, -3, 0.2), 0.1, { a: 2 });
    kit.both((way) => {
      kit.cyl('base', [way * 2.6, 1.2, 0], [way * 2.6, 1.2, 9], 1.15, 1.15, 20);
      kit.cyl('steel', [way * 2.6, 1.2, 9], [way * 2.6, 1.2, 14], 0.7, 0.7, 18);
    });
    kit.hull('base', slab(9, 3.6, 1.6, 0, -0.7, 14), 0.14, { a: 0.8 });
    kit.hull('accent', slab(8, 0.4, 0.2, 0, 2.2, 14.85), 0.03, plain);
    for (const y of [8.5, 17]) kit.cyl('steel', [-25, y, 1.6], [25, y, 1.6], 0.4, 0.4, 10);
  });

/** What a lamp hangs by where no gantry holds it: a pole that goes up into the dark, and its cable. */
export const lampPole = (): Baked =>
  draw(41, (kit) => {
    kit.cyl('steel', [0, 0.7, 0], [0, 26, 0], 0.13, 0.13, 8);
    kit.cyl('dark', [0.2, 1, 0.1], [0.2, 26, 0.1], 0.06, 0.06, 6);
    kit.hull('dark', slab(0.7, 0.5, 0.7, 0, 0.7, 0), 0.06, plain);
  });

/** A lamp in a deep hood, shining down its own -y: the housing, and the lens far up in it. */
export const lamp = (): { readonly body: Baked; readonly lens: Baked } => ({
  body: draw(37, (kit) => {
    kit.lathe(
      'dark',
      [
        [0.1, 0.9],
        [0.5, 0.8],
        [0.62, 0.2],
        [0.95, -0.9],
        [0.86, -0.9],
        [0.5, 0.2],
      ],
      20,
    );
    kit.hull('steel', slab(0.3, 0.7, 0.3, 0, 0.8, 0), 0.04, plain);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      const [x, z] = [Math.cos(a) * 0.86, Math.sin(a) * 0.86];
      kit.cyl('steel', [x, -0.9, z], [-x, -0.9, -z], 0.035, 0.035, 6);
    }
  }),
  lens: draw(38, (kit) =>
    kit.lathe(
      'glow',
      [
        [0.6, -0.42],
        [0.36, -0.5],
        [0, -0.52],
      ],
      18,
    ),
  ),
});
