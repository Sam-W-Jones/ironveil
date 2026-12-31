import {
  clamp01,
  lateGo,
  mix,
  overshoot,
  rush,
  settle,
  shiver,
  shock,
  smooth,
  span,
} from './curve';
import {
  BRACED,
  DIVING,
  DRIVEN,
  HUNG,
  LANDED,
  mirrored,
  mixStance,
  POSED,
  STANDING,
  THROWN,
  type Stance,
} from './stance';
import type { Cues } from './timeline';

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
  /** How far its eyes are lit, its thrusters burn and its wings are open. */
  eyes: number;
  thrust: number;
  wings: number;
}

export const createAct = (): Act => ({
  stance: { ...STANDING },
  ...{ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, spin: 0 },
  ...{ cradle: 0, left: 0, right: 0, eyes: 0, thrust: 0, wings: 0 },
});

/** How high the cradle has it when the picture comes up. */
const HIGH = 15;
/** How far outside the muzzle the first camera stands, and where along its way the pose is struck. */
export const PASS_AT = 185;
export const POSE_AT = 1400;
/** How far the camera beside the rail stands from the sled, and how long the mech takes to reach it. */
export const RAIL_AT = 66;
export const RAIL_MS = 190;

/** How many beats after the muzzle it goes by that camera, and how near it is before it seems to hang there. */
const NEARS = 0.95;
const CLOSE = 6.5;
/** How steeply it pulls up once it is by, in radians, and how fast it goes from there beside how it came. */
const CLIMBS = 0.5;
const LEAVES = 0.62;
/** How fast it spins about its length, in radians a beat, as it comes and as it goes by, and how many beats after the muzzle it slows. */
const SPINS = { from: 2.3, to: 0.35, after: 0.7 } as const;

/** How it goes, `beats` after the muzzle: straight out, and up once it is past the camera. */
export function flightAt(beats: number, out: { y: number; z: number }): { y: number; z: number } {
  // It grows in the camera at one steady rate, is held a moment as it goes by, and shrinks nearly as fast.
  const pace = Math.asinh(PASS_AT / CLOSE) / NEARS;
  const by = beats - NEARS;
  const way = CLOSE * Math.sinh(pace * by * (by > 0 ? LEAVES : 1));
  const up = CLIMBS * smooth((by + 0.05) / 0.6);
  out.y = way > 0 ? way * Math.sin(up) : 0;
  out.z = PASS_AT + (way > 0 ? way * Math.cos(up) : way);
  return out;
}

/** How far it turns to the camera for the pose, in radians: further when its weapon is on that side, or its other wing would be hidden behind it. */
const FACES = { near: 0.3, far: 0.1 } as const;

/** How many beats before the dive's cut it begins to turn over. */
export const TURNS = 0.35;
/** How far from straight down it dives, in radians, and how far it has gone when the picture ends. */
const STEEP = 1.06;
const FALLS = 1300;

const scratch: Stance = { ...STANDING };
/** The pose for one whose weapon is on its left, and on its right. */
export const POSES = { 1: POSED, [-1]: mirrored(POSED) } as const;
const flexed: Stance = { ...STANDING };

/**
 * Works out what everything does at `ms`, with the picture's own time at `flow`, for a camera on `side`.
 * `still` leaves the trembling out, and `lead` is the side of the arm it thrusts out in the pose.
 */
export function actAt(
  out: Act,
  ms: number,
  flow: number,
  cues: Cues,
  side: 1 | -1 = 1,
  still = false,
  lead: 1 | -1 = 1,
): Act {
  Object.assign(out, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, spin: 0 });
  Object.assign(out, { thrust: 0, wings: 0 });
  if (ms < cues.fire) ready(out, ms, flow, cues, still);
  else if (ms < cues.shots.out.from) fired(out, ms, flow, cues, still);
  else flown(out, ms, flow, cues, side, lead);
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
  const awake = span(ms, cues.eyes, cues.eyes + 70);
  // They catch, fail for a moment, and hold.
  out.eyes = still ? awake : awake * (ms > cues.eyes + 90 && ms < cues.eyes + 150 ? 0.25 : 1);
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
  const { from } = shots.rails;
  const lean = overshoot(span(ms, from + beat * 1.5, from + beat * 3), 0.1);
  if (lean > 0) mixStance(stance, { ...stance }, BRACED, lean);
  if (still) return;
  const shaken = trembling(ms, cues);
  stance.chestNod += shiver(flow / 1000, 1) * shaken * 0.8;
  stance.tip += shiver(flow / 1000, 2) * shaken * 0.5;
  stance.leftRaise += shiver(flow / 1000, 3) * shaken * 2;
  stance.rightRaise += shiver(flow / 1000, 4) * shaken * 2;
  out.thrust = 0.4 * flare(ms, cues) + 0.16 * smooth(span(ms, from, cues.hush));
}

/** How far the whole breech trembles as the rings light, from 0 to 1. */
export const trembling = (ms: number, { shots, fire }: Cues): number =>
  ms < fire ? lateGo(span(ms, shots.rails.from, shots.hold.from), 1.6) : 0;

/** The vents' burst as they open, and the low fire left in them. */
const flare = (ms: number, { vent, beat }: Cues): number =>
  ms < vent ? 0 : 3 * shock(ms, vent, beat * 1.3, 50) + 0.21 * span(ms, vent, vent + 60);

/** Both arms draw up, hold, and drop back in the dark of a cut: whatever is on them is tried once. */
function flex(out: Act, ms: number, { hand, beat, shots }: Cues): void {
  const { from } = shots.number;
  const up =
    smooth(span(ms, hand - 60, hand + 90)) *
    (1 - smooth(span(ms, from - beat * 0.05, from + beat * 0.35)));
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

/** Outside: thrown clear, then the pose, then over and down. */
function flown(out: Act, ms: number, flow: number, cues: Cues, side: 1 | -1, lead: 1 | -1): void {
  const { muzzle, open, dive, beat, end, shots } = cues;
  Object.assign(out, { cradle: 1, left: 0, right: 0, eyes: 1 });
  const { stance } = out;
  if (ms < shots.pose.from) {
    const t = (ms - muzzle) / beat;
    if (t < 0) out.z = -40;
    else flightAt(t, out);
    mixStance(stance, DRIVEN, THROWN, settle(t / 0.4));
    // Head first, as a shell goes; then its head comes up and it climbs.
    out.pitch = mix(1.25, 0.85, smooth((t - NEARS - 0.05) / 0.6));
    // It spins as a shell does, but hardly while it fills the picture: its plates would flicker as they went by.
    out.spin =
      -side *
      ((Math.min(t, SPINS.after) - 0.55) * SPINS.from + Math.max(0, t - SPINS.after) * SPINS.to);
    // Its jets are lower while it fills the picture: at full, they would flash as they turn past the lens.
    out.thrust = t < 0 ? 0 : mix(0.55, 1, smooth(Math.abs(t - NEARS) / 0.5));
    return;
  }
  // From here on the camera flies with it: it only drifts against the sky.
  const gather = span(ms, shots.pose.from, open);
  const opened = overshoot(span(ms, open, open + beat * 0.95), 0.16);
  out.z = POSE_AT;
  mixStance(scratch, THROWN, DIVING, settle(gather, 2) * 0.55);
  mixStance(stance, scratch, POSES[lead], opened);
  const float = (flow - open) / 1000;
  stance.leftOut += Math.sin(float * 1.7) * 1.5;
  stance.rightOut += Math.sin(float * 1.4 + 1) * 1.5;
  // It leans at the lens, toward the arm it holds out, and drifts a little.
  out.pitch = mix(mix(1.05, 0.8, gather), 0.5, opened);
  // It comes in leaning the way it left the shot before, which goes by the side the camera stood on.
  out.roll = mix(mix(0.75, 0.32, gather) * side, 0.2 * lead, opened) - float * 0.02;
  out.yaw = mix(0.1, lead === side ? -FACES.far : -FACES.near, opened) * side;
  out.thrust = mix(0.5, 1, clamp01(opened));
  out.wings = opened;
  if (ms > dive - beat * TURNS) over(out, ms, { dive, beat, end, flipped: cues.flipped }, side);
}

/**
 * It goes over sideways until its head is down, and falls away from the camera the way its head points.
 * It goes over the way it was flying, so that its jets stream back along the trail it leaves.
 */
function over(
  out: Act,
  ms: number,
  { dive, beat, end, flipped }: Pick<Cues, 'dive' | 'beat' | 'end' | 'flipped'>,
  side: 1 | -1,
): void {
  const turn = smooth(span(ms, dive - beat * TURNS, flipped));
  mixStance(out.stance, { ...out.stance }, DIVING, turn);
  out.roll = mix(out.roll, side * Math.PI * 0.97, turn);
  out.pitch = mix(out.pitch, STEEP, turn);
  out.yaw *= 1 - turn;
  out.wings *= 1 - settle(span(ms, dive - beat * TURNS, dive + beat * 0.3));
  const gone = span(ms, dive + beat * 0.35, end);
  // Ever faster, so that it grows smaller at one steady rate.
  const fallen = FALLS * rush(gone, 5.2);
  out.y = 2.2 * Math.sin(Math.PI * turn) - Math.cos(STEEP) * fallen;
  out.z = POSE_AT - Math.sin(STEEP) * fallen;
  out.thrust = mix(0.55, 1.5, smooth(span(ms, dive + beat * 0.3, dive + beat * 0.6)));
}
