import { mix, settle, smooth, span } from './curve';
import type { ShotName } from './timeline';
import { blend, bulk, type Framing, type Point, type Scene, type View } from './view';

/** A place `far` from the middle and `turn` degrees round from straight ahead of it, toward `side`. */
const round = (side: number, turn: number, far: number, y: number): Point => [
  side * Math.sin((turn * Math.PI) / 180) * far,
  y,
  Math.cos((turn * Math.PI) / 180) * far,
];

/** Goes from the first of three to the last, and bends toward the one between. */
const bent = (a: View, b: View, c: View, t: number): View =>
  blend(blend(a, b, t), blend(b, c, t), t);

/** From one thing to look at to the next, over a stretch of a long look: it creeps before and after, and never stands still. */
const onward = (t: number, from: number, to: number): number =>
  mix(t, smooth(span(t, from, to)), 0.84);

type Breech = Extract<
  ShotName,
  'lower' | 'stand' | 'clamps' | 'eyes' | 'doors' | 'rails' | 'brace' | 'hold'
>;

/** The shots in the breech: long looks, each of which moves from one thing to the next. */
export const BREECH_SHOTS: Readonly<Record<Breech, Framing>> = {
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
  // Low over the deck, round the front of it, from the first clamp to the second.
  clamps: ({ size: { feet } }, t) => {
    const foot = (
      { min, max }: (typeof feet)['left'],
      way: 1 | -1,
      off: Point,
      up: number,
    ): View => {
      const z = (min.z + max.z) / 2;
      const outside = way > 0 ? max.x : min.x;
      return {
        at: [outside + way * off[0], off[1], z + off[2]],
        to: [(min.x + max.x) / 2 + way * 0.3, up, z],
        fov: 40,
        roll: way * -2.5,
      };
    };
    const left = foot(feet.left, 1, [5.6, 2.6, 7.4], 1.2);
    const right = foot(feet.right, -1, [3.4, 0.8, 7], 1.5);
    const ahead = Math.max(feet.left.max.z, feet.right.max.z);
    const between: View = { at: [0.6, 1.3, ahead + 9.5], to: [0, 1.6, 0], fov: 44, roll: 0 };
    return bent(left, between, right, onward(t, 0.04, 0.96));
  },
  // It comes up with the arm, over the number on its chest, to the face.
  eyes: ({ spots: { arm, armSide: way, chest, head } }, t) => {
    const low: View = {
      at: [arm[0] + way * 4.6, arm[1] - 2.6, arm[2] + 6],
      to: [arm[0], arm[1] - 1.1, arm[2] + 0.2],
      fov: 38,
      roll: way * 5,
    };
    const over: View = {
      at: [chest[0] + way * 3.6, chest[1] - 1.2, chest[2] + 7.4],
      to: [chest[0] + way * 0.8, chest[1], chest[2]],
      fov: 32,
      roll: way * 1,
    };
    // From a little over them, as a deep chest hides a head that sits low behind it.
    const near: View = {
      at: [head[0] + way * 1.2, head[1] + 0.35, head[2] + 5.4],
      to: [head[0], head[1] + 0.14, head[2]],
      fov: 25,
      roll: way * -3.5,
    };
    return bent(low, over, near, onward(t, 0.2, 0.62));
  },
  // From under its jets as they blow clear, and then away down the hall: the light at the far end comes up over its head as the doors part.
  doors: ({ side, size, spots: { back } }, t) => {
    const near: View = {
      at: [back[0] - side * 4.1, back[1] - 3.1, back[2] - 7],
      to: [back[0], back[1] - 0.2, back[2]],
      fov: 48,
      roll: side * 6,
    };
    const over = Math.min(16.2, size.top * 1.2 + 1.5);
    const away: View = {
      at: [side * 0.9, over, -36],
      to: [side * -0.2, size.top * 0.68, 0],
      fov: 24,
      roll: 0,
    };
    const gone = onward(t, 0.2, 0.9);
    // Evenly to the eye: each part of the way takes it as many times farther off as the one before.
    const [from, to] = [near.at[2], away.at[2]];
    const z = from * (to / from) ** gone;
    const view = blend(near, away, (z - from) / (to - from));
    return { ...view, fov: near.fov * (away.fov / near.fov) ** gone, roll: mix(6 * side, 0, gone) };
  },
  // It drops and runs in as the lens widens, so that the mech stays and the barrel opens out behind it.
  rails: (scene, t) => {
    const { side, size } = scene;
    const from = BREECH_SHOTS.doors(scene, 1);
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
  brace: (scene, t) => braced(scene, (t * 0.4 + 0.6 * settle(t, 1.8)) * 0.86),
  hold: (scene, t) => braced(scene, 0.86 + 0.14 * settle(t / 0.6)),
};

/** From the front and low, as it leans into what is coming. */
function braced(scene: Scene, t: number): View {
  const { side, size } = scene;
  const k = bulk(scene);
  return {
    at: [side * mix(-5.6, -3.7, t), mix(2.4, 0.5, t), mix(15, 9.2, t) * k],
    to: [side * 0.1, size.top * mix(0.47, 0.48, t), 0.8],
    fov: mix(52, 62, t),
    roll: side * mix(1.5, 8.5, t),
  };
}
