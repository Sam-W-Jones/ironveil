import type { LegsSpec } from './frame';
import type { WalkMotion } from './motion';

/**
 * Walking and running as plain numbers. One cycle takes the mech `stride`
 * forward, and each foot is planted for a share of it. Seen from the body, a
 * planted foot slides back exactly as fast as the body goes forward, so on
 * the ground it stands still.
 *
 * A short stride is a walk, with a foot always down. The legs only reach so
 * far, so a longer stride plants each foot for less of the cycle, and below
 * half of it the mech leaves the ground between steps: it runs.
 */

const TAU = Math.PI * 2;

/** The share of a cycle each foot is planted for: in a walk, and at the longest stride. */
const PLANTED = { walk: 0.6, least: 0.3 } as const;

/** How much of a leg's length a step may use, so that a knee never locks straight. */
const REACH = 0.98;

/** The most a mech sinks to lengthen its step, as a share of its legs' length. */
const DEEPEST = 0.14;

/** How much closer together the feet are while walking. */
const NARROWED = 0.2;

/** The space kept between the feet when one steps sideways toward the other, for feet as drawn. */
const FOOT_GAP = 1.3;

/** What a stride makes of a pair of legs. It holds for the whole cycle. */
export interface Gait {
  /** The share of the cycle a foot is planted for. */
  planted: number;
  /** How far a foot goes back while planted. */
  travel: number;
  /** The ground a cycle covers: the stride asked for, or the longest these legs can take. */
  stride: number;
  /** How far the pelvis sinks so that the legs reach. */
  sink: number;
  /** 0 standing to 1 walking: draws the feet in under the body. */
  gather: number;
}

export const createGait = (): Gait => ({ planted: 0, travel: 0, stride: 0, sink: 0, gather: 0 });

/** How far a walk's phase moves on, in radians, when the mech covers `distance` on the ground. */
export const walkPhase = (distance: number, stride: number): number =>
  stride > 0 ? (distance / stride) * TAU : 0;

/** How far out a foot stands from the middle. Walking sideways it stays wide, or the feet would meet. */
export const footWidth = (legs: LegsSpec, gather: number, direction: number): number =>
  legs.stance[0] * (1 - gather * NARROWED * Math.cos(direction) ** 2);

/** The farthest a planted foot can go in one step, walking in `direction`. */
function longestTravel(legs: LegsSpec, direction: number): number {
  const length = legs.thigh + legs.shin;
  const height = legs.pelvis + legs.hip[1] - legs.ankle - length * DEEPEST;
  const out = footWidth(legs, 1, direction) - legs.hip[0];
  const ahead = 2 * Math.sqrt((length * REACH) ** 2 - height ** 2 - out ** 2);
  const across = 2 * footWidth(legs, 1, direction) - FOOT_GAP * legs.foot[0];
  return Math.min(
    ahead / Math.max(1e-6, Math.abs(Math.cos(direction))),
    across / Math.max(1e-6, Math.abs(Math.sin(direction))),
  );
}

/** The most ground these legs can cover in one cycle, walking in `direction`, without a foot sliding. */
export const longestStride = (legs: LegsSpec, direction = 0): number =>
  longestTravel(legs, direction) / PLANTED.least;

/** Works out the gait for a walk, into `out`. */
export function measureGait(out: Gait, legs: LegsSpec, walk: WalkMotion): void {
  const farthest = longestTravel(legs, walk.direction);
  const stride = Math.min(Math.max(0, walk.stride), farthest / PLANTED.least);
  out.stride = stride;
  out.planted = stride > 0 ? Math.min(PLANTED.walk, farthest / stride) : PLANTED.walk;
  out.travel = stride * out.planted;
  out.gather = Math.min(1, stride / 3);
  // The step's far end, seen from the hip: it decides how low the hip has to be.
  const ahead = (out.travel / 2) * Math.abs(Math.cos(walk.direction));
  const across = (out.travel / 2) * Math.abs(Math.sin(walk.direction));
  const wide = footWidth(legs, out.gather, walk.direction) - legs.hip[0] + across;
  const reach = (legs.thigh + legs.shin) * REACH;
  const highest = Math.sqrt(Math.max(0, reach ** 2 - ahead ** 2 - wide ** 2));
  const standing = legs.pelvis + legs.hip[1] - legs.ankle;
  out.sink = stride > 0 ? Math.max(0, standing - highest) : 0;
}

/** Where one foot is in its step, seen from the body. */
export interface Step {
  /** How far along the walk's direction it is from where it would stand. */
  along: number;
  /** How far its sole is off the ground. */
  lift: number;
  /** How far its toes point down, in radians. */
  pitch: number;
}

export const createStep = (): Step => ({ along: 0, lift: 0, pitch: 0 });

/** A foot's place in the cycle, from 0 when it lands to 1. The right foot is half a cycle behind. */
export function cycleOf(phase: number, side: 1 | -1): number {
  const cycle = phase / TAU + (side > 0 ? 0 : 0.5);
  return cycle - Math.floor(cycle);
}

/** Works out a foot's step at `cycle`, into `out`. */
export function writeStep(out: Step, gait: Gait, cycle: number): void {
  const half = gait.travel / 2;
  if (cycle < gait.planted) {
    out.along = half - gait.stride * cycle;
    out.lift = 0;
    out.pitch = 0;
    return;
  }
  const u = (cycle - gait.planted) / (1 - gait.planted);
  // It follows through a little as it leaves and draws back before it lands.
  const follow = -0.4 * gait.stride * (1 - gait.planted);
  const forward = u * u * (3 - 2 * u) * 2 - 1;
  const bend = u * (1 - u) * (1 - 2 * u);
  out.along = half * forward + follow * bend;
  const size = Math.min(1, gait.stride / 6);
  out.lift = Math.sin(Math.PI * u) * 0.55 * size;
  // The heel comes up first, and the toes last.
  const roll = Math.sin(TAU * u);
  out.pitch = roll * (roll > 0 ? 0.45 : 0.2) * size;
}

/**
 * How far the body rises or sinks at `cycle` of either foot. Walking, it is
 * highest over a planted foot. Running, it rises while both feet are up.
 */
export function bobAt(gait: Gait, cycle: number): number {
  const half = cycle % 0.5;
  if (gait.planted < 0.5) {
    const u = (half - gait.planted) / (0.5 - gait.planted);
    return u > 0 ? Math.sin(Math.PI * u) ** 2 * (0.5 - gait.planted) * gait.stride * 0.1 : 0;
  }
  const depth = Math.min(0.12, gait.stride * 0.02) * Math.min(1, (gait.planted - 0.5) * 10);
  return (-depth * (1 - Math.cos(2 * TAU * (half - gait.planted / 2)))) / 2;
}
