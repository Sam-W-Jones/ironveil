import { PASS_AT, RAIL_AT, RAIL_MS } from './acting';
import { BREECH_SHOTS } from './breechShots';
import { lateGo, mix, shock, smooth, span } from './curve';
import { behind, FALL_SHOTS } from './fall/shots';
import { NEARS, type ShotName } from './timeline';
import { bulk, type Framing, type Point, type Scene, type View } from './view';

/** Every shot, by how far into it this is. The camera never stands still, but for the held breath. */
const SHOTS: Readonly<Record<ShotName, Framing>> = {
  ...BREECH_SHOTS,
  pass: ({ side, ms, cues }, t) => {
    // It cannot turn as fast as what it follows goes past.
    const turned = smooth(span(ms - cues.fire, RAIL_MS * 0.9, RAIL_MS * 1.3));
    const angle = mix(Math.PI * 0.985, 0.045, turned) * -1;
    const kick = shock(ms, cues.fire + RAIL_MS, 260, 20);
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
  // Beside the muzzle as it goes by; then the camera goes after it, and has come up behind it as the fall begins.
  out: (scene, t) => {
    const { side, act, size, ms, cues } = scene;
    const since = (ms - cues.muzzle) / cues.beat;
    // It waits beside the way of what is coming, and rises a little as that goes by.
    const stands: Point = [
      side * 14,
      mix(2.6, 11, smooth(span(since, NEARS * 0.5, NEARS))),
      PASS_AT,
    ];
    // On the muzzle, until what came out of it is large enough to follow; then it cannot quite keep up.
    const caught = smooth(span(since, NEARS * 0.2, NEARS * 0.75));
    const gone = smooth(span(since, NEARS * 1.15, NEARS * 1.7));
    const chased = smooth(span(ms, cues.by + cues.beat * 0.2, cues.shots.out.to));
    const aim: Point = [act.x, act.y + size.top * 0.5, act.z];
    const after = behind(scene, aim);
    const at = stands.map((v, i) => mix(v, after.at[i], chased)) as Point;
    const far = Math.max(1, Math.hypot(aim[0] - at[0], aim[1] - at[1], aim[2] - at[2]));
    const toMech = aim.map((v, i) => at[i] + ((v - at[i]) / far) * 100) as Point;
    const wall: Point = [side * 7, 3.4, PASS_AT - 100];
    // It leaves the foot of the picture to the line the mech draws.
    const to = wall.map((v, i) => mix(v, toMech[i], caught)) as Point;
    const off = [side * 6 * gone, -8 * gone, 0];
    return {
      at,
      to: to.map((v, i) => mix(v + off[i], after.to[i], chased)) as Point,
      fov: mix(
        mix(mix(72, 66, smooth(since / 3 + 0.5)), 62, caught * (1 - 0.3 * gone)),
        after.fov,
        chased,
      ),
      roll: mix(
        side * mix(mix(6, 8, t), -10, smooth(span(since, NEARS * 0.6, NEARS * 1.5))),
        after.roll,
        chased,
      ),
      follows: caught,
    };
  },
  ...FALL_SHOTS,
};

/** The shot as it is at a moment, with nothing shaking it. */
export const viewOf = (name: ShotName, scene: Scene, rideRoll = 1): View => {
  const { from, to } = scene.cues.shots[name];
  const view = SHOTS[name](scene, span(scene.ms, from, to));
  return name === 'ride' ? { ...view, roll: view.roll * rideRoll } : view;
};
