import type { Point } from '../hull';
import type { Kit } from '../kit';
import { B, S } from '../shapes';
import { circle, TAU } from './machines/round';

/**
 * The shapes of the crawler: a hull between four corner posts, each post on a
 * yoke over a short track. Its measurements are in src/models/crawler.ts.
 */

/** The radius of the wheels a belt runs round, to the middle of its links. */
const WHEEL = 0.86;
/** A wheel has four spokes, and turns by one of them for each pitch of the belt. */
export const PITCH = (WHEEL * TAU) / 4;
/** The straight of the belt, above and below, so that six pitches go round it. */
const STRAIGHT = PITCH;
const LOOP = 6 * PITCH;
/** How far a link stands out from the belt's middle line, and how wide the belt is. */
const LINK = 0.2;
const WIDE = 1.34;
/** How high the wheels' middle is, so that the links lie on the floor. */
const AXLE = WHEEL + LINK;

/** Where a link is `far` round the belt, and how it is turned: along the floor first, then up behind. */
function onBelt(far: number): { at: Point; turn: number } {
  const half = STRAIGHT / 2;
  let left = ((far % LOOP) + LOOP) % LOOP;
  // The belt goes backward along the floor as the track goes forward.
  if (left < STRAIGHT) return { at: [0, -WHEEL, half - left], turn: 0 };
  left -= STRAIGHT;
  if (left < WHEEL * Math.PI) {
    const a = left / WHEEL;
    return { at: [0, -Math.cos(a) * WHEEL, -half - Math.sin(a) * WHEEL], turn: a };
  }
  left -= WHEEL * Math.PI;
  if (left < STRAIGHT) return { at: [0, WHEEL, left - half], turn: Math.PI };
  const a = (left - STRAIGHT) / WHEEL;
  return { at: [0, Math.cos(a) * WHEEL, half + Math.sin(a) * WHEEL], turn: Math.PI + a };
}

/** The links and the wheels, `share` of a pitch on. Every second link has a tall bar across it, for the eye to follow. */
export const belt = (k: Kit, share: number): void => {
  k.at([0, AXLE, 0], 0, () => {
    for (let i = 0; i < 12; i++) {
      const { at, turn } = onBelt((i / 2 + share) * PITCH);
      k.at(at, [turn, 0, 0], () => {
        k.hull(i % 2 ? 'dark' : 'base', B(WIDE, 0.2, PITCH * 0.44, { y: -0.12 }), 0.03, { a: 0, v: 0.75 });
        if (i % 2 === 0) k.hull('plate', B(WIDE * 0.98, 0.16, 0.2, { y: -LINK }), 0.02, { a: 0, v: 0.8 });
      });
    }
    for (const z of [STRAIGHT / 2, -STRAIGHT / 2]) {
      k.at([0, 0, z], [(share * Math.PI) / 2, 0, 0], () => wheel(k));
    }
  });
};

/** A dished wheel with four spokes, its faces out to both sides. */
const wheel = (k: Kit): void => {
  k.both(() =>
    k.at([0.4, 0, 0], [0, 0, -Math.PI / 2], () => {
      k.lathe('steel', [[0.74, -0.1], [0.74, 0.14], [0.6, 0.16], [0.54, 0.06]], 20);
      k.lathe('dark', [[0.56, 0.06], [0.2, 0.02]], 16);
      k.lathe('base', [[0.24, 0], [0.24, 0.22], [0.14, 0.27], [0, 0.27]], 8, { flat: true });
      for (let i = 0; i < 4; i++) {
        k.at([0, 0.08, 0], [0, (i / 4) * TAU, 0], () =>
          k.hull('steel', B(0.44, 0.1, 0.17, { x: 0.4, y: -0.02 }), 0.02, { a: 0 }),
        );
      }
    }),
  );
};

/** What does not run: the frame between the wheels, a guard over the belt, and the post it turns on. */
export const pod = (k: Kit): void => {
  k.hull('dark', B(0.62, 0.72, 2.3, { y: AXLE - 0.36, tw: 0.9, td: 0.8 }), 0.05, { a: 0 });
  k.both(() => {
    // Side frame, with the axles through it.
    k.hull(
      'base',
      [
        [0.7, AXLE + 0.3, 0.86], [0.7, AXLE + 0.3, -0.86], [0.7, AXLE - 0.3, 1.0],
        [0.7, AXLE - 0.3, -1.0], [0.88, AXLE + 0.2, 0.7], [0.88, AXLE + 0.2, -0.7],
        [0.88, AXLE - 0.2, 0.82], [0.88, AXLE - 0.2, -0.82],
      ],
      0.035,
      { a: 0.08 },
    );
    for (const z of [0.67, -0.67]) k.joint([0.8, AXLE, z], [0.98, AXLE, z], 0.2);
    k.cyl('dark', [0.6, AXLE - 0.52, 0], [0.84, AXLE - 0.52, 0], 0.24, 0.24, 14);
    // The yoke comes up on both sides of the belt, to the post.
    k.hull(
      'base',
      [
        [0.74, AXLE + 0.1, 0.4], [0.74, AXLE + 0.1, -0.4], [0.94, AXLE + 0.1, 0.34],
        [0.94, AXLE + 0.1, -0.34], [0.7, 2.24, 0.36], [0.7, 2.24, -0.36], [0.9, 2.2, 0.3],
        [0.9, 2.2, -0.3], [0.4, 2.56, 0.34], [0.4, 2.56, -0.34],
      ],
      0.04,
    );
  });
  // A narrow guard over the belt, ahead and behind: the links run in the open on both sides of it.
  for (const way of [1, -1]) {
    k.hull(
      'base',
      S([
        [0.4, 2.2, way * 0.34], [0.36, 2.18, way * 0.95], [0.26, 2.06, way * 1.3],
        [0.36, 2.42, way * 0.36], [0.3, 2.36, way * 0.95], [0.2, 2.18, way * 1.34],
      ]),
      0.035,
      { a: 0.1 },
    );
    k.hull('accent', B(0.3, 0.05, 0.3, { y: 2.38, z: way * 0.72 }), 0.015, { a: 0 });
  }
  k.hull('base', [...circle(8, 0.72, 2.3, TAU / 16), ...circle(8, 0.6, 2.62, TAU / 16)], 0.05);
  k.cyl('steel', [0, 2.6, 0], [0, 3.1, 0], 0.4, 0.4, 20);
};

/** The hull, with a housing over each of the `corners` for a track's post. */
export const hull = (k: Kit, corners: readonly { readonly x: number; readonly z: number }[]): void => {
  // Drawn about the waist, 4.7 above the floor.
  k.cyl('dark', [0, 0.05, 0], [0, 0.72, 0], 0.62, 0.56, 28);
  k.cyl('steel', [0, 0.5, 0], [0, 0.6, 0], 0.68, 0.68, 32);
  k.hull('base', [...circle(8, 1.5, -0.2, TAU / 16), ...circle(8, 1.42, 0.12, TAU / 16), ...circle(8, 0.95, 0.42, TAU / 16)], 0.05);
  // A tub between the posts, its nose lower than its deck.
  k.hull(
    'base',
    S([
      [1.3, -0.1, 1.7], [1.42, -0.55, 2.1], [1.2, -1.5, 1.7], [0.7, -0.1, 2.05], [0.7, -0.6, 2.6],
      [0.6, -1.4, 2.2], [1.3, -0.06, -1.8], [1.42, -0.6, -2.2], [1.2, -1.5, -1.9],
    ]),
    0.07,
  );
  k.hull('dark', S([[1.0, -1.4, 1.5], [1.0, -1.4, -1.6], [0.7, -2.0, 1.2], [0.7, -2.0, -1.3]]), 0.05, { a: 0 });
  const plate = k.hull(
    'base',
    S([
      [0.6, -0.16, 2.2], [0.66, -0.62, 2.72], [0.5, -1.3, 2.4], [0.5, -0.2, 1.9], [0.5, -1.2, 2.0],
    ]),
    0.045,
    { plain: true },
  );
  k.decal(plate, [0, 0.5, 1], '4', 0.44, 0.34);
  k.hull(
    'accent',
    S([
      [0.86, -0.3, 2.22], [1.16, -0.34, 2.08], [0.86, -0.44, 2.34], [1.16, -0.48, 2.18], [0.9, -0.4, 2.0],
    ]),
    0.02,
    { a: 0 },
  );
  k.both(() => {
    k.at([0.62, -0.5, -2.14], [0.1, Math.PI, 0], () => k.vent(0.8, 0.5, 5));
    // Exhaust stacks behind the deck.
    k.cyl('dark', [0.98, -0.06, -1.5], [1.02, 0.5, -1.72], 0.15, 0.17, 14);
    k.cyl('steel', [1.015, 0.44, -1.7], [1.025, 0.56, -1.745], 0.2, 0.2, 14);
  });
  for (const { x, z } of corners) {
    // An arm out from the tub, and a drum that takes the post.
    const side = Math.sign(x);
    const way = Math.sign(z);
    k.hull(
      'dark',
      [
        [side * 0.9, -0.5, way * 0.7], [side * 0.9, -1.3, way * 0.7], [side * 1.0, -0.5, way * 1.9],
        [side * 1.0, -1.3, way * 1.9], [x, -0.75, z - 0.45], [x, -0.75, z + 0.45],
        [x, -1.35, z - 0.45], [x, -1.35, z + 0.45],
      ],
      0.05,
      { a: 0 },
    );
    k.at([x, 0, z], 0, () => {
      k.hull('base', [...circle(8, 0.76, -1.36, TAU / 16), ...circle(8, 0.76, -0.74, TAU / 16), ...circle(8, 0.56, -0.44, TAU / 16)], 0.05);
      k.lathe('steel', [[0.5, -0.46], [0.5, -0.36], [0.3, -0.33], [0, -0.33]], 14);
      k.cyl('steel', [0, -1.6, 0], [0, -1.3, 0], 0.5, 0.56, 18);
    });
    k.piston([side * 0.85, -1.2, way * 0.5], [x - side * 0.2, -1.5, z - way * 0.34], 0.1);
  }
};
