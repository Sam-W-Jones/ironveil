import type { FlareKind } from '../sim/gear';
import { both, flash, ring, streak, type Draw } from './flarePen';
import { ringOf } from './looks';

/** The moments of the couplings that have one of their own: see gearFlares.ts. */

const { cos, sin, PI } = Math;

/** The tongues of a blast: how far to the side each points, in radians, and how long beside the middle one. */
const TONGUES = [
  { aside: 0, long: 1 },
  { aside: 0.2, long: 0.8 },
  { aside: -0.2, long: 0.8 },
  { aside: 0.42, long: 0.55 },
  { aside: -0.42, long: 0.55 },
] as const;

/** A blast out of a barrel the way it was fired, `reach` pixels long, and longer the larger it is. */
const blast =
  (reach: number, more = 0): Draw =>
  (flare, pen) => {
    const { marks } = pen.moment;
    const { x, y, angle, size } = flare;
    const full = (reach + more * size) * (0.45 + 0.55 * pen.share);
    const strength = (1 - pen.share) ** 1.5;
    for (const { aside, long } of TONGUES) {
      marks.band(x, y, angle + aside, full * long, 13 * strength + 2, pen.your.line, strength);
    }
    marks.band(x, y, angle, full * 0.7, 9 * strength, pen.your.heart, strength);
    flash(reach * 0.2)(flare, pen);
  };

/** Ice thrown off in splinters, each its own way: `angle` is only a number to turn them by. */
const splinters: Draw = ({ x, y, size, angle: turn }, { moment: { marks }, your, share }) => {
  const strength = 1 - share * share;
  const far = size * (0.35 + 1.1 * (1 - (1 - share) ** 2));
  marks.onPlane(x, y, size, your.frost, 0.6 * (1 - share) ** 2);
  marks.onPlane(x, y, far, ringOf(your.frost, 3 * strength, far), 0.6 * strength);
  marks.light(x, y, size * 2.2, your.pool, strength);
  for (let k = 0; k < 9; k++) {
    const angle = turn + (k * 2 * PI) / 9;
    const out = far * (k % 2 === 0 ? 1 : 0.7);
    const long = size * (k % 3 === 0 ? 0.55 : 0.36);
    marks.band(x + cos(angle) * out, y + sin(angle) * out, angle, long, 5, your.heart, strength);
  }
};

/** What a throw leaves where you stood, and the streaks of your going after it. */
const heave: Draw = ({ x, y, size, angle }, pen) => {
  const { your, share } = pen;
  const { marks } = pen.moment;
  const strength = 1 - share;
  const reach = 18 + 30 * share;
  marks.onFloor(x, y, reach, ringOf(your.edge, 6 * strength, reach), strength);
  for (const aside of [0, 12, -12]) {
    const from = { x: x - sin(angle) * aside, y: y + cos(angle) * aside };
    const long = size * (aside === 0 ? 1 : 0.65);
    marks.band(from.x, from.y, angle, long, 6 * strength, your.line, 0.9 * strength);
  }
};

/** A blow gone through a wall: the way it took, and a ring where it came out. */
const breach: Draw = (flare, pen) => {
  const { x, y, size, angle } = flare;
  streak(flare, pen);
  pen.moment.marks.band(x, y, angle, size, 20 * (1 - pen.share), pen.your.glow, 1 - pen.share);
  const end = { ...flare, x: x + cos(angle) * size, y: y + sin(angle) * size, size: 40 };
  ring()(end, pen);
};

/** A burst drawn out of where it would have been, `size` pixels along to the point that has it. */
const gather: Draw = ({ x, y, size, angle }, { moment: { marks }, your, share }) => {
  const gone = size * share;
  const [fromX, fromY] = [x + cos(angle) * gone, y + sin(angle) * gone];
  marks.band(fromX, fromY, angle, size - gone, 7 * (1 - share), your.line, 1 - share);
  marks.onPlane(fromX, fromY, 9 * (1 - share) + 3, your.core, 1);
  const reach = 26 * (1 - share);
  marks.onPlane(x, y, reach, ringOf(your.edge, 3, reach), 1 - share);
};

/** One ring after another out of the same middle. */
const twice: Draw = (flare, pen) => {
  ring()(flare, pen);
  const later = (pen.share - 0.3) / 0.7;
  if (later > 0) ring()(flare, { ...pen, share: later });
};

type PairKind = Extract<
  FlareKind,
  | 'greet'
  | 'shatter'
  | 'heave'
  | 'breach'
  | 'gather'
  | 'collapse'
  | 'blunderbuss'
  | 'relieve'
  | 'covered'
>;

/** How long each shows, in steps, and how. */
export const pairFlares: Readonly<Record<PairKind, readonly [steps: number, draw: Draw]>> = {
  greet: [12, blast(76)],
  shatter: [26, splinters],
  heave: [20, heave],
  breach: [18, breach],
  gather: [14, gather],
  collapse: [34, both(twice, flash(46))],
  blunderbuss: [16, blast(110, 6)],
  relieve: [24, ring(false, true)],
  covered: [26, both(ring(), flash(34))],
};
