import { PASS_AT, POSE_AT, RAIL_AT, type Act } from './acting';
import { lateGo, mix, settle, shock, smooth, span } from './curve';
import type { Size } from './rider';
import type { Cues, ShotName } from './timeline';

export type Point = [x: number, y: number, z: number];

/** Where the camera is, what it looks at, how wide it sees and how far it leans to its left, both in degrees. */
export interface View {
  readonly at: Point;
  readonly to: Point;
  readonly fov: number;
  readonly roll: number;
  /** How much it follows what is in the middle of the picture, from 0 to 1: that is not smeared as it turns. */
  readonly follows?: number;
}

/** The places on the mech that the close shots look at, as it stands. */
export interface Spots {
  readonly head: Point;
  readonly chest: Point;
  readonly back: Point;
  /** The middle of the forearm whose weapon is tried, and the side it is on. */
  readonly arm: Point;
  readonly armSide: 1 | -1;
  /** Its head on the ride, bent low as it is. */
  readonly driven: Point;
  /** How far it reaches from its middle in the pose, arms out. */
  readonly reach: number;
}

/** What a shot needs to know. */
export interface Scene {
  readonly ms: number;
  readonly cues: Cues;
  readonly act: Act;
  readonly size: Size;
  readonly spots: Spots;
  readonly side: 1 | -1;
}

const blend = (from: View, to: View, share: number): View => ({
  at: from.at.map((v, i) => mix(v, to.at[i], share)) as Point,
  to: from.to.map((v, i) => mix(v, to.to[i], share)) as Point,
  fov: mix(from.fov, to.fov, share),
  roll: mix(from.roll, to.roll, share),
});

/** A place `far` from the middle and `turn` degrees round from straight ahead of it, toward `side`. */
const round = (side: number, turn: number, far: number, y: number): Point => [
  side * Math.sin((turn * Math.PI) / 180) * far,
  y,
  Math.cos((turn * Math.PI) / 180) * far,
];

type Framing = (scene: Scene, share: number) => View;

/** How a close shot moves: thrown at what it is of, and then hardly at all, so that it can be read. */
const snap = (t: number): number => 0.86 * settle(t / 0.42, 3) + 0.14 * t;

/** Its size beside the usual one's, for how far off the camera stands. */
const bulk = ({ size }: Scene): number => Math.max(0.92, Math.min(1.3, size.top / 11.6));

/** How far the usual mech reaches in the pose. */
const REACH = 8.4;
/** How much farther than it one with long arms or wide legs reaches: the camera stands off as far again. */
const wide = ({ spots }: Scene): number => Math.max(1, spots.reach / REACH);

/** How far down the camera looks after the dive, in radians. */
const BOWS = 0.2;

/** Every shot, by how far into it this is. The camera never stands still, but for the held breath. */
const SHOTS: Readonly<Record<ShotName, Framing>> = {
  lower: (scene, t) => {
    const { side, act, size } = scene;
    const k = bulk(scene);
    return {
      at: round(side, mix(78, 38, smooth(t)), mix(17.5, 16, t) * k, mix(0.5, 0.9, t)),
      to: [0, act.y * 0.56 + size.top * mix(0.34, 0.5, t), 0],
      fov: 46,
      roll: side * mix(-5, -2, t),
    };
  },
  stand: (scene, t) => {
    const { side, size } = scene;
    const k = bulk(scene);
    return {
      at: round(
        side,
        mix(38, -24, smooth(t * 0.94 + 0.03)),
        mix(16, 13.2, t) * k,
        mix(0.9, 0.35, t),
      ),
      to: [0, size.top * mix(0.5, 0.56, t), 0],
      fov: 46,
      roll: side * mix(-2, 3.5, t),
    };
  },
  lockLeft: ({ size, side }, t) => {
    const { min, max } = size.feet.left;
    const z = (min.z + max.z) / 2;
    return {
      at: [max.x + mix(7.4, 5, snap(t)), mix(2.6, 1.7, snap(t)), z + side * mix(6, 4.2, snap(t))],
      to: [(min.x + max.x) / 2 + 0.3, 1.05, z],
      fov: 38,
      roll: mix(-2, 4, snap(t)),
    };
  },
  lockRight: ({ size, side }, t) => {
    const { min, max } = size.feet.right;
    const z = (min.z + max.z) / 2;
    return {
      at: [min.x - mix(5, 3.1, snap(t)), mix(0.9, 0.5, snap(t)), z - side * mix(6.8, 4.5, snap(t))],
      to: [(min.x + max.x) / 2 - 0.2, 1.5, z],
      fov: 42,
      roll: mix(0, -7, snap(t)),
    };
  },
  // From a little over them, as a deep chest hides a head that sits low behind it.
  eyes: ({ spots: { head }, side }, t) => ({
    at: [head[0] + side * mix(3.8, 1.4, snap(t)), head[1] + 0.3, head[2] + mix(9.4, 5.2, snap(t))],
    to: [head[0], head[1] + 0.16, head[2]],
    fov: 25,
    roll: side * mix(4, -4, snap(t)),
  }),
  // It comes up with the arm.
  hand: ({ spots: { arm, armSide } }, t) => ({
    at: [
      arm[0] + armSide * mix(5.6, 3.9, snap(t)),
      arm[1] - mix(3.4, 1.3, snap(t)),
      arm[2] + mix(6.4, 4.7, snap(t)),
    ],
    to: [arm[0], arm[1] - mix(2.2, 0.1, snap(t)), arm[2] + 0.4],
    fov: 38,
    roll: armSide * mix(-3, 7, snap(t)),
  }),
  // From under the jets, looking up its back.
  vent: ({ spots: { back }, side }, t) => ({
    at: [
      back[0] - side * mix(5.4, 3.3, snap(t)),
      back[1] - mix(1.2, 3.5, snap(t)),
      back[2] - mix(8.4, 6.2, snap(t)),
    ],
    to: [back[0], back[1] - 0.1, back[2]],
    fov: 50,
    roll: side * mix(-2, 8, snap(t)),
  }),
  number: ({ spots: { chest }, side }, t) => ({
    at: [
      chest[0] - side * mix(5.2, 2.1, snap(t)),
      chest[1] - mix(2.2, 1.1, snap(t)),
      chest[2] + mix(7.6, 6.3, snap(t)),
    ],
    to: [chest[0], chest[1] + 0.15, chest[2]],
    fov: 27,
    roll: side * mix(-4, 5, snap(t)),
  }),
  // It rises behind the mech's back, and the light at the far end comes up over its head as the doors part.
  doors: ({ side, size }, t) => {
    const over = Math.min(16.2, size.top * 1.2 + 1.5);
    const up = smooth(t * 0.9 + 0.05);
    return {
      at: [side * mix(3.4, 0.9, up), mix(5.2, over, up), mix(-43, -36, t)],
      to: [side * mix(0.6, -0.2, up), size.top * mix(0.5, 0.68, up), 0],
      fov: 24,
      roll: side * mix(-5, 0, up),
    };
  },
  // It drops and runs in as the lens widens, so that the mech stays and the barrel opens out behind it.
  rails: (scene, t) => {
    const { side, size } = scene;
    const from = SHOTS.doors(scene, 1);
    const near: View = {
      at: [side * 6.6, 4.6, -9.6 * bulk(scene)],
      to: [side * -0.3, size.top * 0.5, 9],
      fov: 80,
      roll: side * -5,
    };
    const share = smooth(t * 0.98) * 0.94 + 0.06 * t;
    const view = blend(from, near, share);
    // The lens opens as the camera nears, to keep the mech one size: neither goes evenly.
    const far = Math.hypot(view.at[0], view.at[2]);
    const wide = (2 * Math.atan(((9.6 - 2.4 * share) * bulk(scene)) / far) * 180) / Math.PI;
    return { ...view, fov: Math.min(near.fov, Math.max(from.fov, wide)) };
  },
  brace: (scene, t) => braced(scene, settle(t, 1.6) * 0.86),
  hold: (scene, t) => braced(scene, 0.86 + 0.14 * settle(t / 0.6)),
  pass: ({ side, ms, cues }, t) => {
    // It cannot turn as fast as what it follows goes past.
    const turned = smooth(span(ms - cues.fire, 172, 262));
    const angle = mix(Math.PI * 0.985, 0.045, turned) * -1;
    const kick = shock(ms, cues.fire + 190, 260, 20);
    return {
      at: [side * 6.1, 0.2, RAIL_AT],
      to: [
        side * (6.1 - 6.1 * (turned > 0.99 ? 0.1 : 0.4)) + side * Math.sin(angle) * 30,
        mix(3.4, 4.2, turned) + kick,
        RAIL_AT + Math.cos(angle) * 30,
      ],
      fov: mix(50, 62, t),
      roll: side * mix(-9, 7, turned),
    };
  },
  ride: (scene, t) => {
    const { size, side, spots } = scene;
    const k = bulk(scene);
    // It gains on the camera slowly, and then all at once.
    const far = mix(12 * k, 1.5, lateGo(t, 1.3));
    const [hx, hy, hz] = spots.driven;
    const close = lateGo(t, 1.6);
    return {
      at: [side * mix(3.2, 0.5, close) + hx * close, mix(1.4, hy - 1.0, close), hz + far],
      to: [hx * close, mix(size.top * 0.42, hy - 0.1, close), hz * close],
      fov: mix(94, 74, lateGo(t, 2.2)),
      roll: side * mix(-15, 9, smooth(t)),
    };
  },
  out: (scene, t) => {
    const { side, act, size, ms, cues } = scene;
    const since = (ms - cues.muzzle) / cues.beat;
    // It is face to face with what is coming, and rises out of its way at the last moment.
    const at: Point = [
      side * 6.2 * wide(scene),
      mix(2.6, 13.5, smooth(span(since, 0.42, 1))),
      PASS_AT,
    ];
    // On the muzzle, until what came out of it is large enough to follow; then it cannot quite keep up.
    const caught = smooth(span(since, 0.12, 0.6));
    const gone = smooth(span(since, 1.1, 1.7));
    const aim: Point = [act.x, act.y + size.top * 0.5, act.z];
    const far = Math.max(1, Math.hypot(aim[0] - at[0], aim[1] - at[1], aim[2] - at[2]));
    const toMech = aim.map((v, i) => at[i] + ((v - at[i]) / far) * 100) as Point;
    const wall: Point = [-side * 1.5, 4.2, PASS_AT - 100];
    // It leaves the foot of the picture to the line the mech draws.
    const to = wall.map((v, i) => mix(v, toMech[i], caught)) as Point;
    return {
      at,
      to: [to[0] + side * 6 * gone, to[1] - 8 * gone, to[2]],
      fov: mix(mix(42, 38, t), 62, caught * (1 - 0.3 * gone)),
      roll: side * mix(mix(6, 8, t), -10, smooth(span(since, 0.7, 1.4))),
      follows: caught,
    };
  },
  pose: (scene, t) => {
    const { side, size, spots } = scene;
    // It goes on round the held pose, and the sun and the ship slide by behind.
    const turned = mix(-0.6, -0.2, mix(t, settle(t, 1.6), 0.4)) * side;
    const high = span(spots.head[1] / size.top, 0.82, 0.87);
    // A long limb that comes toward the lens looks longer still.
    const off = Math.max(bulk(scene), 0.92 * wide(scene) ** 1.25);
    const far = mix(9, 18, settle(t / 0.4, 2.4)) * off * mix(1, 0.86, span(t, 0.3, 1));
    return {
      at: [
        Math.sin(turned) * far,
        // As high as its chest, and higher for a frame whose head sits low: its collar would hide its face.
        size.top * 0.5 + mix(-1, 0.2, settle(t)) + 1.8 * (1 - high),
        POSE_AT + Math.cos(turned) * far,
      ],
      to: [0, size.top * 0.63, POSE_AT],
      fov: 50,
      roll: side * mix(-13, -5, settle(t / 0.7)),
    };
  },
  dive: (scene, t) => {
    const from = SHOTS.pose(scene, 1);
    const { act } = scene;
    // It bows after the mech, but never lets the planet's edge out of the picture.
    const follow = smooth(span(t, 0.1, 0.75));
    const at: Point = [from.at[0], from.at[1] + t * 2.5, from.at[2] + t * 2];
    const far = at[2] - POSE_AT;
    return {
      at,
      to: [
        mix(from.to[0], act.x * 0.4, follow),
        mix(from.to[1], at[1] - Math.tan(BOWS) * far, follow),
        POSE_AT,
      ],
      // It leans after the last of the light, so that the end is not a still picture.
      fov: mix(from.fov, 54, follow) - 12 * lateGo(t, 2.2),
      roll: mix(from.roll, 0, follow) + scene.side * 7 * lateGo(t, 1.8),
    };
  },
};

/** From the front and low, as it leans into what is coming. */
function braced(scene: Scene, t: number): View {
  const { side, size } = scene;
  const k = bulk(scene);
  return {
    at: [side * mix(-4.8, -3.7, t), mix(1.7, 0.5, t), mix(13.4, 9.2, t) * k],
    to: [side * 0.1, size.top * mix(0.45, 0.48, t), 0.8],
    fov: mix(54, 62, t),
    roll: side * mix(3, 8.5, t),
  };
}

/** The shot as it is at a moment, with nothing shaking it. */
export const viewOf = (name: ShotName, scene: Scene, rideRoll = 1): View => {
  const { from, to } = scene.cues.shots[name];
  const view = SHOTS[name](scene, span(scene.ms, from, to));
  return name === 'ride' ? { ...view, roll: view.roll * rideRoll } : view;
};
