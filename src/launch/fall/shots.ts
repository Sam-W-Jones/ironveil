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

/** The middle of the mech, but for what throws it about: the camera does not go along with that. */
const middle = ({ size }: Scene): Point => [0, size.top * 0.5, FALL_AT];

/**
 * From behind it, over its back, and down on to its shoulder. It is one move over two shots:
 * `t` is from 0 to 1 in the first, and on to 2 in the second.
 */
function over(scene: Scene, t: number): Stand {
  const { side } = scene;
  const marks = (...of: [number, number][]): number => through(t, of);
  return {
    down: marks([0, 3], [0.14, 7], [0.46, 46], [0.74, 62], [1.02, 64], [1.4, 66], [2, 68]),
    turn: side * marks([0, 6], [0.5, 18], [0.95, 33], [1.5, 29], [2, 20]),
    far: marks([0, 30], [0.4, 21], [0.95, 13.6], [1.42, 8.6], [2, 7.9]) * room(scene),
    across: side * marks([0, 0], [0.9, 0.02], [1.5, -0.1], [2, -0.13]),
    up: marks([0, 0.04], [0.5, 0.02], [0.95, 0], [1.5, -0.32], [2, -0.36]),
    fov: marks([0, 52], [0.8, 56], [1.5, 68], [2, 70]),
    roll: side * marks([0, -9], [0.5, 0], [1, 8], [1.5, 9], [2, 4]),
  };
}

/** How it stands as the fall begins, to a middle at `of`: the shot before this one ends there. */
export const behind = (scene: Scene, of: Point): View => stood(of, over(scene, 0));

export const FALL_SHOTS: Readonly<Record<FallShot, Framing>> = {
  over: (scene, t) => stood(middle(scene), over(scene, t)),
  air: (scene, t) => stood(middle(scene), over(scene, 1 + t)),
  // Out ahead first, over the whole of it, and then down, as the ground takes all of the picture.
  under: (scene, t) => {
    const { side, cues, ms } = scene;
    const held = smooth(span(ms, cues.brake, cues.brake + cues.beat));
    const marks = (...of: [number, number][]): number => through(t, of);
    return stood(middle(scene), {
      down: marks([0, 13], [0.22, 17], [0.5, 36], [0.74, 53], [1, 60]),
      turn: side * marks([0, 12], [0.5, 4], [1, -7]),
      far: mix(marks([0, 20.5], [0.5, 19.5], [1, 19]), 18, held) * room(scene),
      across: side * marks([0, -0.13], [0.5, -0.05], [1, 0.02]),
      up: marks([0, -0.12], [0.45, -0.02], [0.68, -0.08], [1, 0.02]),
      fov: marks([0, 58], [0.6, 62], [1, 66]),
      roll: side * marks([0, 9], [0.5, 1], [1, -6]),
    });
  },
};
