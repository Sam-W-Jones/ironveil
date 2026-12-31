import type { Tuning } from '../config/tuning';

/**
 * The pose of a dash, for each kind of legs: a function of how long ago it
 * began, and no more. The springs in bodywork.ts carry the mech into it and
 * out of it.
 */

/** What a mech goes about on, as far as its poses go. */
export type Carriage = 'lunge' | 'spin' | 'carve' | 'slip' | 'leap' | 'shove' | 'lurch';

/** How one leg is held: swung ahead of the line of the body, and drawn up (1) or stretched (-1). */
interface LegPose {
  ahead: number;
  tuck: number;
}

/** A pose. Angles are in radians and lengths in pixels. */
export interface DashPose {
  /** Whether there is any. */
  on: boolean;
  /** How far all of it lies over: the way it goes, and to the left of that. */
  tip: number;
  roll: number;
  /** Turned about its own length. */
  spin: number;
  width: number;
  height: number;
  /** How far it leaves the floor, or goes down toward it. */
  rise: number;
  /** The leg that leads and the other one, and how far both swing to the left of the way it goes. */
  readonly lead: LegPose;
  readonly rear: LegPose;
  sweep: number;
  /** Free arms: how far behind it, how far out, and how far their elbows bend. */
  armsBack: number;
  armsOut: number;
  /** How far what carries it goes nose down. */
  hull: number;
  tuck: number;
  /** How far all its feet are behind it, in model units. */
  stride: number;
}

export const createDashPose = (): DashPose => ({
  on: false,
  tip: 0,
  roll: 0,
  spin: 0,
  width: 1,
  height: 1,
  rise: 0,
  lead: { ahead: 0, tuck: 0 },
  rear: { ahead: 0, tuck: 0 },
  sweep: 0,
  armsBack: 0,
  armsOut: 0,
  hull: 0,
  tuck: 0,
  stride: 0,
});

const RADIANS = Math.PI / 180;
const TURN = Math.PI * 2;

/** Eased from 0 to 1, slow at both ends. */
const smooth = (t: number): number => {
  const held = Math.max(0, Math.min(1, t));
  return held * held * (3 - 2 * held);
};

/** Up and down again: 0 at both ends, and 1 for most of the way between. */
const hump = (t: number): number => Math.sin(Math.PI * Math.max(0, Math.min(1, t))) ** 0.6;

/** Puts a pose back to one of nothing at all, but for its arms and the leg that trails. */
function clear(pose: DashPose): void {
  pose.tip = pose.roll = pose.spin = pose.rise = pose.sweep = 0;
  pose.hull = pose.tuck = pose.stride = 0;
  pose.width = pose.height = 1;
  hold(pose.lead, 0, 0);
  hold(pose.rear, 0, -1);
  arms(pose, 1.2, 0.1);
}

function hold(leg: LegPose, ahead: number, tuck: number): void {
  leg.ahead = ahead;
  leg.tuck = tuck;
}

function arms(pose: DashPose, back: number, out: number): void {
  pose.armsBack = back;
  pose.armsOut = out;
}

/** The dash of a body: on what it goes, how many seconds it takes, and whether it is a jump that lifts all of it by itself. */
export interface Dashed {
  readonly carriage: Carriage;
  readonly dashTime: number;
  readonly jumps?: boolean;
}

/**
 * Writes the pose `age` seconds into a dash. Some go on for a moment after
 * the dash itself: `pose.on` says whether there still is one.
 */
export function poseDash(
  pose: DashPose,
  { carriage: kind, dashTime: lasts, jumps }: Dashed,
  age: number,
  { dashPose: look, body }: Pick<Tuning, 'dashPose' | 'body'>,
): void {
  const { spins } = body;
  const through = age / Math.max(lasts, 0.01);
  clear(pose);
  pose.on = age < lasts;
  switch (kind) {
    case 'lunge':
      pose.tip = look.lungeDeg * RADIANS;
      hold(pose.lead, 0.55, 1);
      hold(pose.rear, -0.12, -1);
      break;
    case 'spin': {
      const turns = look.spinMs / 1000;
      pose.on = age < Math.max(lasts, turns * 0.95 * spins);
      pose.tip = look.spinDeg * RADIANS * (age < lasts ? 1 : 0.55);
      pose.spin = TURN * smooth(age / turns) * Math.round(spins);
      hold(pose.lead, 0.1, -0.7);
      // With its arms out: held in, nothing of it is seen to go round.
      arms(pose, 0.2, 1);
      break;
    }
    case 'carve': {
      // Feet first, as on a board, over to one side and through to the other.
      const round = TURN * Math.min(1, through);
      pose.tip = -look.carveBackDeg * RADIANS;
      pose.roll = look.carveDeg * RADIANS * Math.sin(TURN * Math.min(1, through) ** 0.85);
      pose.sweep = -look.carveLegDeg * RADIANS * Math.sin(round - 0.7);
      pose.rise = -5 * hump(through);
      hold(pose.lead, 0.62, -0.5);
      hold(pose.rear, 0.25, 0.2);
      arms(pose, 0.3, 1.05);
      break;
    }
    case 'slip': {
      // It is not seen to move: only to be thin here, and then to be there.
      const thin = hump(through) * spins;
      pose.width = 1 + (look.slipWide - 1) * thin;
      pose.height = 1 + (look.slipTall - 1) * thin;
      hold(pose.lead, -0.2, -1);
      arms(pose, 0, -0.2);
      break;
    }
    case 'leap': {
      // Its feet stay drawn up for as long as a jump takes, and it goes no higher than that has it.
      const time = jumps ? lasts : look.leapMs / 1000;
      const part = Math.min(1, age / time);
      const up = Math.sin(Math.PI * part);
      pose.on = age < time;
      pose.rise = jumps ? 0 : look.leapPx * up;
      pose.tuck = Math.min(1, up * 1.5);
      pose.tip = 0.45 * Math.cos(Math.PI * part);
      pose.hull = 0.24 * Math.cos(Math.PI * part);
      arms(pose, 0.9, 0.6);
      break;
    }
    case 'shove':
      pose.hull = look.shoveDeg * RADIANS;
      pose.rise = -look.shovePx * (1 - 0.6 * through);
      pose.tip = 0.55;
      // They all push off behind it, and then all reach ahead to catch it.
      pose.stride = through < 0.6 ? look.strideOut : -look.strideOut * 0.5;
      break;
    case 'lurch':
      pose.on = age < lasts * 1.25;
      pose.hull = look.lurchDeg * RADIANS * (through < 0.45 ? 1 : -0.9);
      pose.tip = through < 0.45 ? 0.45 : -0.2;
      break;
  }
}
