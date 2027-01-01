import { lateGo, mix, overshoot, settle, shiver, shock, smooth, span } from './curve';
import { falls, loosen } from './fall/body';
import { BRACED, DRIVEN, HUNG, LANDED, mixStance, STANDING, THROWN, type Stance } from './stance';
import { NEARS, type Cues } from './timeline';

/** Where the mech is at a moment, and what it and the machine round it are doing. */
export interface Act {
  readonly stance: Stance;
  /** Its feet, from where the sled waits; or outside, from the muzzle. */
  x: number;
  y: number;
  z: number;
  /** Its turns, in radians: head forward, to its left, and over to its left. */
  pitch: number;
  yaw: number;
  roll: number;
  /** ...and how far it has turned about its own length. */
  spin: number;
  /** How far the cradle that lowered it has let go and gone up, from 0 to 1. */
  cradle: number;
  /** How far each clamp has closed on it. */
  left: number;
  right: number;
  /** How far its eyes are lit, and its thrusters burn. */
  eyes: number;
  thrust: number;
  /** How far the air burns on what is foremost of it. */
  heat: number;
  /** What hangs loose on it. */
  readonly loose: Loose;
}

/** What the air does to it that no stance says: all in radians, but where it is a share. */
export interface Loose {
  /** How far what it carries on its back is dragged after it, and its aerials: upward, and to its right. */
  pack: number;
  whip: number;
  whipSide: number;
  /** How far each shoulder plate lifts, in model units. */
  leftPlate: number;
  rightPlate: number;
  /** For one that has more legs than two, or none: how far those are drawn up, and trail, in model units. */
  tuck: number;
  trail: number;
}

export const createAct = (): Act => ({
  stance: { ...STANDING },
  ...{ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, spin: 0 },
  ...{ cradle: 0, left: 0, right: 0, eyes: 0, thrust: 0, heat: 0 },
  loose: { ...TIGHT },
});

/** Nothing on it hangs loose. */
const TIGHT: Loose = {
  ...{ pack: 0, whip: 0, whipSide: 0, leftPlate: 0, rightPlate: 0, tuck: 0, trail: 0 },
};

/** How high the cradle has it when the picture comes up. */
const HIGH = 15;
/** How far outside the muzzle the first camera stands, and where along its way the fall is played. */
export const PASS_AT = 185;
export const FALL_AT = 1400;
/** How far the camera beside the rail stands from the sled, and how long the mech takes to reach it. */
export const RAIL_AT = 66;
export const RAIL_MS = 560;

/** How near that camera it is before it seems to hang there. */
const CLOSE = 15;
/** How steeply it pulls up once it is by, in radians, and how fast it goes from there beside how it came. */
const CLIMBS = 0.5;
/** How far from upright it lies as it goes, and how far it is still turned about its length once it has slowed. */
export const CLIMBING = 0.85;
const LEAVES = 0.42;
/** How fast it spins about its length as it comes, in radians a beat, how many beats after the muzzle it begins to slow, and how quickly it does. */
const SPINS = { from: 1.5, after: 1.5, over: 0.2 } as const;
export const SPUN = SPINS.from * SPINS.over;

/** How it goes, `beats` after the muzzle: straight out, and up once it is past the camera. */
export function flightAt(beats: number, out: { y: number; z: number }): { y: number; z: number } {
  // It grows in the camera at one steady rate, is held a moment as it goes by, and shrinks nearly as fast.
  const pace = Math.asinh(PASS_AT / CLOSE) / NEARS;
  const by = beats - NEARS;
  const way = CLOSE * Math.sinh(pace * by * (by > 0 ? LEAVES : 1));
  const up = CLIMBS * smooth((by + 0.1) / 1.1);
  out.y = way > 0 ? way * Math.sin(up) : 0;
  out.z = PASS_AT + (way > 0 ? way * Math.cos(up) : way);
  return out;
}

const flexed: Stance = { ...STANDING };

/**
 * Works out what everything does at `ms`, with the picture's own time at `flow`, for a camera on `side`.
 * `still` leaves the trembling out.
 */
export function actAt(
  out: Act,
  ms: number,
  flow: number,
  cues: Cues,
  side: 1 | -1 = 1,
  still = false,
): Act {
  Object.assign(out, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, spin: 0 });
  Object.assign(out, { thrust: 0, heat: 0 });
  Object.assign(out.loose, TIGHT);
  if (ms < cues.fire) ready(out, ms, flow, cues, still);
  else if (ms < cues.shots.out.from) fired(out, ms, flow, cues, still);
  else if (ms < cues.shots.over.from) flown(out, ms, cues, side);
  else falls(out, ms, flow, cues, side, still);
  return out;
}

/** In the breech: it comes down, is clamped, wakes, and leans into the brace. */
function ready(out: Act, ms: number, flow: number, cues: Cues, still: boolean): void {
  const { beat, touch, shots } = cues;
  const { stance } = out;
  const down = span(ms, 0, touch);
  // The cradle slows as it nears the sled, and lets go of the last of the way.
  out.y =
    ms < touch ? mix(HIGH, 0.5, settle(down, 1.7)) * (1 - lateGo(span(ms, touch - 90, touch))) : 0;
  out.cradle = lateGo(span(ms, touch - 60, touch + beat * 2.4), 1.6);
  out.left = lateGo(span(ms, cues.lockLeft - 130, cues.lockLeft), 2.5);
  out.right = lateGo(span(ms, cues.lockRight - 130, cues.lockRight), 2.5);
  // They catch, and swell. They do not fail and catch again: so near the lens, that would be a flash.
  out.eyes = mix(
    span(ms, cues.eyes, cues.eyes + 70),
    settle(span(ms, cues.eyes, cues.eyes + beat)),
    0.6,
  );
  if (ms < touch) {
    mixStance(stance, HUNG, STANDING, smooth(span(ms, touch - 400, touch)));
    return;
  }
  // Its knees take the weight, and straighten.
  const give = shock(ms, touch, beat * 1.9, 70);
  mixStance(stance, STANDING, LANDED, give);
  stance.chestTip += 2.4 * (shock(ms, cues.lockLeft, 420) - shock(ms, cues.lockRight, 420));
  stance.tip += 1.1 * (shock(ms, cues.lockLeft, 420) - shock(ms, cues.lockRight, 420));
  flex(out, ms, cues);
  // It sinks a little as the rings light, and leans all the way in once it is seen from in front.
  const { rails, brace } = shots;
  const sinks = smooth(span(ms, rails.from + beat * 1.5, rails.to - beat * 0.5));
  const leans = overshoot(span(ms, brace.from - beat * 0.1, brace.from + beat * 1.7), 0.1);
  const lean = mix(0.34 * sinks, 1, leans);
  if (lean > 0) mixStance(stance, { ...stance }, BRACED, lean);
  // All the while the rails fill, they draw the sled back against its stop, and it has to lean harder to stay upright.
  const load = lateGo(span(ms, brace.from + beat * 0.8, cues.fire), 1.3);
  out.z = -DRAWN * load;
  for (const [key, by] of STRAIN) stance[key] += by * load;
  if (still) return;
  const shaken = trembling(ms, cues);
  stance.chestNod += shiver(flow / 1000, 1) * shaken * 1.3;
  stance.tip += shiver(flow / 1000, 2) * shaken * 0.9;
  stance.leftRaise += shiver(flow / 1000, 3) * shaken * 3.2;
  stance.rightRaise += shiver(flow / 1000, 4) * shaken * 3.2;
  stance.headNod += shiver(flow / 1000, 5) * shaken * 1.1;
  out.loose.leftPlate = 0.045 * shaken * (1 + shiver(flow / 1000, 6));
  out.loose.rightPlate = 0.045 * shaken * (1 + shiver(flow / 1000, 7));
  out.thrust = 0.4 * flare(ms, cues) + 0.16 * smooth(span(ms, rails.from, brace.from)) + 0.3 * load;
}

/** How far the charge draws the sled back, and how much harder it leans by then, in degrees. */
const DRAWN = 0.7;
const STRAIN = [
  ...([['nod', 5], ['chestNod', 6], ['headNod', -6]] as const),
  ...([['leftRaise', -9], ['rightRaise', -9], ['leftBend', 12], ['rightBend', 12]] as const),
] as const; // prettier-ignore

/** How far the whole breech trembles as the rings light, from 0 to 1, and on to the shot. */
export const trembling = (ms: number, { shots, fire }: Cues): number =>
  ms < fire
    ? 0.6 * lateGo(span(ms, shots.rails.from, shots.hold.from), 1.6) +
      0.4 * lateGo(span(ms, shots.brace.from, fire), 2)
    : 0;

/** The vents' burst as they open, and the low fire left in them. */
const flare = (ms: number, { vent, beat }: Cues): number =>
  ms < vent ? 0 : 3 * shock(ms, vent, beat * 1.3, 50) + 0.21 * span(ms, vent, vent + 60);

/** Both arms draw up and hold, and sink again once the camera has gone behind it: whatever is on them is tried once. */
function flex(out: Act, ms: number, { hand, beat, shots }: Cues): void {
  const { from } = shots.doors;
  const up =
    overshoot(span(ms, hand - 60, hand + beat * 0.7), 0.07) *
    (1 - smooth(span(ms, from, from + beat * 1.2)));
  if (up <= 0) return;
  Object.assign(flexed, out.stance, { own: 1, leftOut: 26, rightOut: 26 });
  Object.assign(flexed, { leftRaise: 4, leftBend: 66, rightRaise: 4, rightBend: 66 });
  mixStance(out.stance, { ...out.stance }, flexed, up);
}

/** In the barrel: it is there, and then it is not; then the camera is with it. */
function fired(out: Act, ms: number, flow: number, cues: Cues, still: boolean): void {
  const t = ms - cues.fire;
  Object.assign(out, { cradle: 1, left: 1, right: 1, eyes: 1 });
  const shaken = still ? 0 : 1;
  mixStance(out.stance, BRACED, DRIVEN, settle(t / 160, 2));
  out.stance.chestNod += shiver(flow / 1000, 1) * 1.3 * shaken;
  out.stance.tip += shiver(flow / 1000, 2) * 0.7 * shaken;
  out.stance.leftRaise += (shiver(flow / 1000, 3) * 4 - 4) * shaken;
  out.stance.rightRaise += (shiver(flow / 1000, 4) * 4 + 4) * shaken;
  const riding = ms >= cues.shots.ride.from;
  out.z = riding ? 0 : RAIL_AT * (t / RAIL_MS) ** 2.3;
  out.thrust = riding ? 0.55 + 0.45 * span(ms, cues.shots.ride.from, cues.shots.ride.to) : 0.8;
}

/** Its fire goes out as the camera comes up behind it, before it tips over. */
export const burning = (ms: number, { shots: { out }, beat }: Cues): number =>
  1 - smooth(span(ms, out.to - beat * 0.95, out.to - beat * 0.2));

/** Outside: thrown clear, and gone past the camera. */
function flown(out: Act, ms: number, cues: Cues, side: 1 | -1): void {
  const { muzzle, beat } = cues;
  Object.assign(out, { cradle: 1, left: 0, right: 0, eyes: 1 });
  const t = (ms - muzzle) / beat;
  // Until then it is in the barrel still.
  if (t < 0) out.z = -40;
  else flightAt(t, out);
  mixStance(out.stance, DRIVEN, THROWN, settle(t / 0.4));
  loosen(out, ms, cues);
  // Head first, as a shell goes; then its head comes up and it climbs.
  out.pitch = mix(1.25, CLIMBING, smooth((t - NEARS - 0.05) / 1.1));
  // It spins as a shell does, but hardly while it fills the picture: its plates would flicker as they went by.
  const late = Math.max(0, t - SPINS.after);
  const slowed = SPINS.over * (1 - Math.exp(-late / SPINS.over));
  out.spin = -side * SPINS.from * (Math.min(t, SPINS.after) - SPINS.after + slowed);
  // Its jets are lower while it fills the picture: at full, they would flash as they turn past the lens.
  out.thrust = t < 0 ? 0 : mix(0.55, 1, smooth(Math.abs(t - NEARS) / 0.9)) * burning(ms, cues);
}
