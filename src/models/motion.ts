import type { Act } from './act';
import { calmBody, createBodyMotion, type BodyMotion } from './bodyMotion';
import type { MovingPiece, Part } from './part';

/** The two arms, or legs, by the mech's own left and right. */
export const SIDES = ['left', 'right'] as const;

export type Side = (typeof SIDES)[number];

/** Where else than on an arm a mech may have a gun: where its head would be, and over its back. */
export const STANDS = ['neck', 'rack'] as const;
export type Stand = (typeof STANDS)[number];

/** Every place a gun may be. */
export const GUN_PLACES = [...SIDES, ...STANDS] as const;
export type GunPlace = Side | Stand;

export const isSide = (place: GunPlace): place is Side => place === 'left' || place === 'right';

/** The way +x lies for each side: a mech's own left is at +x. */
export const SIDE_SIGN: Readonly<Record<Side, 1 | -1>> = { left: 1, right: -1 };

/** What one arm is doing. Angles are in radians; the rest run from 0 to 1 unless said. */
export interface ArmMotion {
  /** Raises the weapon. At 1 it is level and points exactly where the torso's twist does. */
  aim: number;
  /** Brings the arm across the body, as behind a shield. */
  guard: number;
  /** Winds the arm back for a blow, and below 0 carries it through. */
  swing: number;
  /** Throws the arm back from a shot: about 0.5 for a light gun, 2.5 for a heavy one. */
  kick: number;
  /** How far the elbow bends while the weapon hangs. See `carryAngle` for a long one. */
  carry: number;
  /** The least `aim` it has: a mech that stands on something wide carries its weapons clear of it. */
  rest: number;
  /** How far the weapon tips out of line with the forearm while it hangs. */
  droop: number;
  /** How much of the usual inward turn a hanging weapon has. */
  roll: number;
}

/** A walk: one full cycle, a step with each foot, takes the mech `stride` forward. */
export interface WalkMotion {
  /**
   * Where in the cycle it is, in radians: the left foot lands at 0 and the
   * right at pi. Advance it by `walkPhase` for the ground covered, and a
   * planted foot stays exactly where it landed.
   */
  phase: number;
  /** The ground one cycle covers, in model units: 0 stands still. No more than `longestStride`. */
  stride: number;
  /** Which way it walks, from the way the legs face: 0 forward, pi/2 to its own left, pi backward. */
  direction: number;
}

/** How one leg of a mech in the air hangs. */
export interface HangingLeg {
  /** How far it swings from where it hangs at rest, in radians: ahead of the mech, and toward its own left. */
  ahead: number;
  across: number;
  /** 1 for a leg whose thrusters are out: it hangs down, nearly straight. */
  dead: number;
  /** What the rest of the body makes of that: it throws the leg further ahead and across, and draws it up (1) or stretches it (-1). */
  throwAhead: number;
  throwAcross: number;
  tuck: number;
}

/** A mech held up by its thrusters. With `air` at 0 it stands on its feet and the rest counts for nothing. */
export interface FlightMotion {
  /** 0 stands, 1 hangs clear of the floor. */
  air: number;
  /** How far its hips are over where they stand, and how far they drift from it, in model units. */
  rise: number;
  driftX: number;
  driftZ: number;
  readonly legs: Readonly<Record<Side, HangingLeg>>;
}

/** Where the hips ride on something other than the body's own legs, from where those would have them. */
export interface SeatMotion {
  /** In model units. */
  up: number;
  /** In radians: tipped forward, and toward its own left. */
  forward: number;
  side: number;
}

/** Everything `pose` reads. Change the numbers, then pose. */
export interface Motion {
  /** Turns the torso from the way the legs face, in radians, toward its own left above 0. */
  twist: number;
  /** Turns the head from the way the torso faces, in radians. */
  look: number;
  /** Tips the torso forward, in radians, along the legs' facing whatever the twist. */
  leanForward: number;
  /** Tips the torso toward the mech's own left, in radians, across the legs' facing. */
  leanSide: number;
  /** Bends the knees, 0 to 1: before a jump, or under a heavy blow. */
  squat: number;
  readonly walk: WalkMotion;
  readonly flight: FlightMotion;
  readonly seat: SeatMotion;
  readonly arms: Readonly<Record<Side, ArmMotion>>;
  /** How it throws itself about: see bodyMotion.ts. At rest it changes nothing. */
  readonly body: BodyMotion;
  /** How a scripted scene has it hold itself, added to all of this, or null in play. */
  act: Act | null;
}

/** How far the elbow of an empty hand bends: the least any weapon is carried at. */
export const REST_CARRY = 0.34;

const restingArm = (): ArmMotion => ({
  aim: 0,
  guard: 0,
  swing: 0,
  kick: 0,
  carry: REST_CARRY,
  rest: 0,
  droop: 0,
  roll: 1,
});

const hangingLeg = (): HangingLeg => ({
  ahead: 0,
  across: 0,
  dead: 0,
  throwAhead: 0,
  throwAcross: 0,
  tuck: 0,
});

/** A mech standing idle with nothing in its hands. */
export const createMotion = (): Motion => ({
  twist: 0,
  look: 0,
  leanForward: 0,
  leanSide: 0,
  squat: 0,
  walk: { phase: 0, stride: 0, direction: 0 },
  flight: {
    air: 0,
    rise: 0,
    driftX: 0,
    driftZ: 0,
    legs: { left: hangingLeg(), right: hangingLeg() },
  },
  seat: { up: 0, forward: 0, side: 0 },
  arms: { left: restingArm(), right: restingArm() },
  body: createBodyMotion(),
  act: null,
});

/** Lets a mech stand as it is built, but for its walk, its flight and its arms: as when it is set down, or a scene is to pose it. */
export function restMotion(motion: Motion): void {
  motion.look = 0;
  calmBody(motion.body);
  for (const side of SIDES) {
    const leg = motion.flight.legs[side];
    leg.throwAhead = leg.throwAcross = leg.tuck = 0;
  }
}

/** How a part's moving pieces are driven beyond idling: what the reference's effects set. */
export interface PartDrive {
  /** Spins the barrels and the sensor head fast, as when firing or scanning. */
  fast?: boolean;
  /** Lifts a floating piece by this many model units, or tips an aiming one up by this many radians. */
  raise?: number;
  /** Holds a turning piece at this angle in radians, and a counter-turning one at its opposite. */
  turn?: number;
  /** Holds every piece still, for a picture that must not change. */
  still?: boolean;
}

/** How fast the barrels turn, in radians a second, and how fast their speed follows. */
const BARREL_SPEED = { idle: 0.35, fast: 30, follow: 3 };
const SPIN_SPEED = { idle: 0.9, fast: 7 };

/** How much of a gap an aiming piece closes each second, as the exponent of its decay. */
const AIM_FOLLOW = 7;

/** Each part's barrel speed, which carries on from one call to the next. */
const barrelSpeed = new WeakMap<Part, number>();

/**
 * Gives a part's moving pieces their idle motion, as the reference page does:
 * barrels creep round, a sensor head turns, a drone bobs and sways in the
 * air, a dish pans, and an aiming piece nods and sweeps. A machine's rings and
 * turning head idle here too. Call it once a frame with the clock in seconds,
 * the time since the last call, and how awake the part is, 0 to 1: a part on
 * offer idles at 0, and a fitted one that is chosen at 1. Pieces a part lacks
 * are skipped. It reads nothing but the part's own pieces, so it may run
 * before or after the rig's pose.
 */
export function animateParts(
  part: Part,
  time: number,
  dt: number,
  activity: number,
  drive: PartDrive = {},
): void {
  const { moving } = part;
  const t = drive.still ? 0 : time;
  const step = drive.still ? 0 : dt;
  const { barrels, spin, counter, float, aim, dish, load } = moving;
  if (barrels) {
    const target = drive.fast ? BARREL_SPEED.fast : BARREL_SPEED.idle * activity;
    const speed = mix(barrelSpeed.get(part) ?? 0, target, 1 - Math.exp(-dt * BARREL_SPEED.follow));
    barrelSpeed.set(part, speed);
    barrels.node.rotation.z += speed * step;
  }
  const round = step * (drive.fast ? SPIN_SPEED.fast : SPIN_SPEED.idle);
  if (spin) turnPiece(spin, round, drive.turn);
  if (counter) turnPiece(counter, -round, drive.turn === undefined ? undefined : -drive.turn);
  if (float) {
    const { node, restPosition } = float;
    node.position.y = restPosition.y + Math.sin(t * 1.7) * 0.07 + (drive.raise ?? 0);
    node.rotation.set(Math.sin(t * 1.1) * 0.05, Math.sin(t * 0.6) * 0.35, Math.sin(t * 1.4) * 0.05);
  }
  if (aim) {
    const { node, restRotation } = aim;
    const goal = restRotation.x + (drive.raise ?? 0);
    node.rotation.x += (goal - node.rotation.x) * (1 - Math.exp(-dt * AIM_FOLLOW));
    node.rotation.y = Math.sin(t * 0.5) * 0.05 * activity;
  }
  if (dish) dish.node.rotation.y = Math.sin(t * 0.7) * 0.3;
  // What hangs from an arm sways a little.
  if (load) load.node.rotation.y = Math.sin(t * 1.3) * 0.08 * activity;
}

/** Turns a piece on by `by`, or to `to` if that is given. */
function turnPiece({ node, restRotation }: MovingPiece, by: number, to?: number): void {
  node.rotation.y = to === undefined ? node.rotation.y + by : restRotation.y + to;
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
