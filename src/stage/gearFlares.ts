import { Vector3 } from 'three';
import { FLARE_STEPS, type Flare, type FlareKind } from '../sim/gear';
import { ringOf } from './looks';
import type { Moment } from './moment';
import { place } from './space';
import { hotLooks, type HotLooks } from './tone';
import { yourLooks, type YourLooks } from './yourLooks';

const at = new Vector3();
const way = new Vector3();
const { cos, sin, PI, hypot } = Math;

/** What draws one moment: `share` is how far through it is, from 0 to 1. */
interface Pen {
  readonly moment: Moment;
  readonly your: YourLooks;
  readonly hot: HotLooks;
  readonly share: number;
  /** Where the mech is drawn. */
  readonly x: number;
  readonly y: number;
}
type Draw = (flare: Flare, pen: Pen) => void;

/** A ring that runs out to `size`, or in from it. */
const ring =
  (hot = false, inward = false): Draw =>
  ({ x, y, size }, { moment: { marks }, your, hot: heat, share }) => {
    const reach = size * (inward ? 1 - share : 1 - (1 - share) ** 3);
    const look = hot ? heat.flame : your.edge;
    marks.onPlane(x, y, reach, ringOf(look, 3 + 7 * (1 - share), reach), 1 - share);
    marks.onPlane(x, y, reach, your.fill, (hot ? 0 : 0.25) * (1 - share));
    marks.light(x, y, size * 1.3, hot ? heat.pool : your.pool, 1 - share);
  };

/** A flash in the air, `size` pixels across. */
const flash =
  (size: number, hot = false): Draw =>
  ({ x, y }, { moment: { marks, space }, your, hot: heat, share }) => {
    place(at, space, x, y, space.plane);
    marks.inAir(at, size * (0.6 + share), hot ? heat.flame : your.glow, 1 - share);
    marks.inAir(at, size * 0.45, hot ? heat.core : your.core, (1 - share) ** 2);
    marks.light(x, y, size * 3, hot ? heat.pool : your.pool, 1 - share);
  };

/** The same, round the mech wherever it has got to. */
const onYou =
  (draw: Draw): Draw =>
  (flare, pen) =>
    draw({ ...flare, x: pen.x, y: pen.y }, pen);

const both =
  (...draws: Draw[]): Draw =>
  (flare, pen) =>
    draws.forEach((draw) => draw(flare, pen));

/** Two strokes across what an enemy was about to do. */
const cross: Draw = ({ x, y, size }, { moment: { marks }, your, share }) => {
  const reach = size + 16;
  const strength = 1 - share * share;
  marks.onPlane(x, y, reach, ringOf(your.edge, 4, reach), strength);
  for (const angle of [PI / 4, (3 * PI) / 4]) {
    const [fromX, fromY] = [x - cos(angle) * reach, y - sin(angle) * reach];
    marks.band(fromX, fromY, angle, reach * 2, 7, your.line, strength);
    marks.band(fromX, fromY, angle, reach * 2, 3, your.heart, strength);
  }
};

/** A line of light from where it was the way it went, `size` long. */
const streak: Draw = ({ x, y, size, angle }, { moment: { marks }, your, share }) => {
  marks.band(x, y, angle, size, 7 * (1 - share), your.line, 1 - share);
  marks.band(x, y, angle, size * Math.min(1, share * 3), 3, your.heart, 1 - share);
};

/** A line from the mech to a place. */
const tether: Draw = ({ x, y }, pen) => {
  const { your, share, moment } = pen;
  const [dx, dy] = [x - pen.x, y - pen.y];
  moment.marks.band(pen.x, pen.y, Math.atan2(dy, dx), hypot(dx, dy), 4, your.line, 1 - share);
};

/** A round leaving a cell of the rack, over your shoulder. */
const launch: Draw = ({ x, y, angle }, { moment: { marks, space }, hot, share }) => {
  place(at, space, x, y, space.plane + 22);
  way.set(cos(angle), 0.7, sin(angle)).normalize();
  marks.jet(at, way, 34 * (1 - share), 15, hot.flame, 1 - share);
  way.negate();
  marks.jet(at, way, 20 * (1 - share), 12, hot.flame, 0.6 * (1 - share));
  marks.inAir(at, 7, hot.core, (1 - share) ** 2);
};

/** Dust thrown out along the floor. */
const dust: Draw = ({ x, y }, { moment: { marks }, your, share }) => {
  const reach = 20 + 60 * share;
  marks.onFloor(x, y, reach, ringOf(your.edge, 8 * (1 - share), reach), 1 - share);
  marks.light(x, y, 90, your.pool, 1 - share);
};

/** How long each moment shows, in steps, and how. */
const FLARES: Readonly<Record<FlareKind, readonly [steps: number, draw: Draw]>> = {
  launch: [9, launch],
  loaded: [20, onYou((flare, pen) => ring()({ ...flare, size: 40 }, pen))],
  beam: [16, onYou(flash(34))],
  freeze: [26, ring()],
  jam: [34, cross],
  cold: [18, onYou((flare, pen) => ring(false, true)({ ...flare, size: 60 }, pen))],
  heap: [30, flash(20, true)],
  pickup: [20, flash(16, true)],
  assay: [36, both(flash(30, true), (flare, pen) => ring(true)({ ...flare, size: 46 }, pen))],
  blades: [16, (flare, pen) => ring(true)({ ...flare, size: 70 }, pen)],
  drag: [26, onYou(ring(false, true))],
  riposte: [26, both(ring(), flash(40))],
  reprisal: [16, flash(24)],
  bloom: [30, onYou(both(ring(true), flash(30, true)))],
  whiteHeat: [22, onYou(both(flash(26), (f, pen) => ring()({ ...f, size: 44 }, pen)))],
  relay: [24, streak],
  clear: [20, ring()],
  eat: [12, flash(9)],
  sent: [14, flash(20)],
  built: [22, onYou((flare, pen) => ring(false, true)({ ...flare, size: 44 }, pen))],
  both: [18, both(flash(20), (flare, pen) => ring()({ ...flare, size: 34 }, pen))],
  follow: [18, tether],
  throw: [14, flash(18)],
  catch: [16, onYou((flare, pen) => ring()({ ...flare, size: 34 }, pen))],
  edge: [14, onYou(flash(24))],
  hotStart: [22, onYou(flash(24, true))],
  handOver: [10, flash(15)],
  lift: [26, dust],
  settle: [26, dust],
};

/** The moments of your parts, each drawn for as long as it lasts: what src/sim/gear.ts calls flares. */
export class GearFlares {
  private readonly your = yourLooks();
  private readonly hot = hotLooks();

  draw(x: number, y: number, moment: Moment): void {
    const { world, tuning, alpha } = moment;
    const [your, hot] = [this.your(tuning), this.hot(tuning)];
    for (const flare of world.field.flares) {
      const [steps, draw] = FLARES[flare.kind];
      const share = (flare.age + alpha) / Math.min(steps, FLARE_STEPS);
      if (share < 1) draw(flare, { moment, your, hot, share, x, y });
    }
  }
}
