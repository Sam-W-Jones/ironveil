import { FALL_AT } from '../acting';
import { mix, smooth, span, through } from '../curve';
import type { FallShot } from '../timeline';
import { bulk, type Framing, type Point, type Scene, type View } from '../view';

const RAD = Math.PI / 180;

/** How the camera stands to the mech, wherever that is. */
interface Stand {
  /** How far below level it looks, and how far round to a side, in degrees. */
  readonly down: number;
  readonly turn: number;
  /** How far off it is, and how far it has the mech off the middle: across and up, as shares of that. */
  readonly far: number;
  readonly across: number;
  readonly up: number;
  readonly fov: number;
  readonly roll: number;
}

/** The camera that stands like that to a middle at `of`. */
function stood(of: Point, { down, turn, far, across, up, fov, roll }: Stand): View {
  const [sd, cd, st, ct] = [
    Math.sin(down * RAD),
    Math.cos(down * RAD),
    Math.sin(turn * RAD),
    Math.cos(turn * RAD),
  ];
  const look: Point = [st * cd, -sd, ct * cd];
  const right: Point = [-ct, 0, st];
  const over: Point = [st * sd, cd, ct * sd];
  const at = of.map((v, i) => v - far * (look[i] + right[i] * across + over[i] * up)) as Point;
  return { at, to: at.map((v, i) => v + look[i] * 100) as Point, fov, roll, follows: 1 };
}

/** Its size beside the usual one's, for how far off the camera stands: lying in the air, a broad one takes up more of the picture than a tall one. */
const room = (scene: Scene): number => Math.max(bulk(scene), scene.size.half * 0.25);

/** As far as the usual one reaches, and as its feet stand from its middle, in model units. */
const USUAL = { reach: 7.5, stands: 3.3 };

/** How much farther off the camera stands where it is closest, for long arms, or for feet that stand wide. */
const wide = ({ size, spots }: Scene): number =>
  Math.max(
    0,
    0.16 * (spots.reach - USUAL.reach),
    Math.min(0.4, 0.19 * (size.stands - USUAL.stands)),
  );

/** How far off the camera stands, `close` being how near it is to its closest: only there does it make room for what is wide. */
const standOff = (scene: Scene, close: number): number =>
  mix(room(scene), Math.max(room(scene), 0.97 + wide(scene)), close);

/** How much higher it then has the mech, whose arm hangs below it, as a share of how far off it is. */
const lift = (scene: Scene, close: number): number =>
  0.06 * close * Math.min(1, wide(scene) / 0.35);

/** The middle of the mech, but for what throws it about: the camera does not go along with that. */
const middle = ({ size }: Scene): Point => [0, size.top * 0.5, FALL_AT];

/**
 * From behind it, over its back, and down on to its shoulder. It is one move over two shots:
 * `t` is from 0 to 1 in the first, and on to 2 in the second.
 */
function over(scene: Scene, t: number): Stand {
  const { side } = scene;
  const marks = (...of: [number, number][]): number => through(t, of);
  const close = marks([0.5, 0], [0.95, 1]);
  return {
    down: marks([0, 3], [0.14, 7], [0.46, 44], [0.74, 56], [1.02, 56], [1.4, 52], [2, 52]),
    turn: side * marks([0, 6], [0.5, 26], [0.95, 54], [1.5, 66], [2, 62]),
    far: marks([0, 30], [0.4, 21], [0.95, 15], [1.42, 11.4], [2, 10.6]) * standOff(scene, close),
    across: side * marks([0, 0], [0.9, 0.02], [1.5, -0.04], [2, -0.05]),
    up: marks([0, 0.04], [0.5, 0.02], [0.95, 0], [1.5, -0.08], [2, -0.1]) + lift(scene, close),
    fov: marks([0, 52], [0.8, 55], [1.5, 60], [2, 60]),
    roll: side * marks([0, -9], [0.5, 0], [1, 8], [1.5, 9], [2, 4]),
  };
}

/** How it stands as the fall begins, to a middle at `of`: the shot before this one ends there. */
export const behind = (scene: Scene, of: Point): View => stood(of, over(scene, 0));

export const FALL_SHOTS: Readonly<Record<FallShot, Framing>> = {
  over: (scene, t) => stood(middle(scene), over(scene, t)),
  air: (scene, t) => stood(middle(scene), over(scene, 1 + t)),
  // It comes out close above it, as it went in; then it is left behind a little, and the ground lies before it; and then down, as that takes all of the picture.
  under: (scene, t) => {
    const { side, cues, ms } = scene;
    const held = smooth(span(ms, cues.brake, cues.brake + cues.beat));
    const marks = (...of: [number, number][]): number => through(t, of);
    const close = marks([0.3, 1], [0.6, 0]);
    return stood(middle(scene), {
      down: marks([0, 50], [0.12, 46], [0.42, 33], [0.72, 50], [1, 62]),
      turn: side * marks([0, 60], [0.14, 50], [0.48, 12], [1, -7]),
      far:
        mix(marks([0, 11.2], [0.12, 12], [0.45, 16.5], [0.7, 17], [1, 19]), 18, held) *
        standOff(scene, close),
      across: side * marks([0, -0.05], [0.45, -0.05], [1, 0.02]),
      up: marks([0, -0.1], [0.45, -0.1], [0.68, -0.08], [1, 0.02]) + lift(scene, close),
      fov: marks([0, 60], [0.45, 62], [1, 66]),
      roll: side * marks([0, 4], [0.5, 1], [1, -6]),
    });
  },
};
