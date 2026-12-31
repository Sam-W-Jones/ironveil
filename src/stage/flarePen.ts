import { Vector3 } from 'three';
import type { Flare } from '../sim/gear';
import { ringOf } from './looks';
import type { Moment } from './moment';
import { place } from './space';
import type { HotLooks } from './tone';
import type { YourLooks } from './yourLooks';

/** What draws the moments of your parts, and what most of them are made of: see gearFlares.ts. */

const at = new Vector3();

/** What draws one moment: `share` is how far through it is, from 0 to 1. */
export interface Pen {
  readonly moment: Moment;
  readonly your: YourLooks;
  readonly hot: HotLooks;
  readonly share: number;
  /** Where the mech is drawn. */
  readonly x: number;
  readonly y: number;
}
export type Draw = (flare: Flare, pen: Pen) => void;

/** A ring that runs out to `size`, or in from it. */
export const ring =
  (hot = false, inward = false): Draw =>
  ({ x, y, size }, { moment: { marks }, your, hot: heat, share }) => {
    const reach = size * (inward ? 1 - share : 1 - (1 - share) ** 3);
    const look = hot ? heat.flame : your.edge;
    marks.onPlane(x, y, reach, ringOf(look, 3 + 7 * (1 - share), reach), 1 - share);
    marks.onPlane(x, y, reach, your.fill, (hot ? 0 : 0.25) * (1 - share));
    marks.light(x, y, size * 1.3, hot ? heat.pool : your.pool, 1 - share);
  };

/** A flash in the air, `size` pixels across. */
export const flash =
  (size: number, hot = false): Draw =>
  ({ x, y }, { moment: { marks, space }, your, hot: heat, share }) => {
    place(at, space, x, y, space.plane);
    marks.inAir(at, size * (0.6 + share), hot ? heat.flame : your.glow, 1 - share);
    marks.inAir(at, size * 0.45, hot ? heat.core : your.core, (1 - share) ** 2);
    marks.light(x, y, size * 3, hot ? heat.pool : your.pool, 1 - share);
  };

/** The same, round the mech wherever it has got to. */
export const onYou =
  (draw: Draw): Draw =>
  (flare, pen) =>
    draw({ ...flare, x: pen.x, y: pen.y }, pen);

export const both =
  (...draws: Draw[]): Draw =>
  (flare, pen) =>
    draws.forEach((draw) => draw(flare, pen));

/** A line of light from where it was the way it went, `size` long. */
export const streak: Draw = ({ x, y, size, angle }, { moment: { marks }, your, share }) => {
  marks.band(x, y, angle, size, 7 * (1 - share), your.line, 1 - share);
  marks.band(x, y, angle, size * Math.min(1, share * 3), 3, your.heart, 1 - share);
};
