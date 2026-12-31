import type { Vector3 } from 'three';
import type { LegsSpec } from './frame';
import { SIDE_SIGN, type FlightMotion, type Side } from './motion';

/**
 * How two legs hang from a mech that its thrusters hold up. Nothing here
 * steps: each leg is a weight on a hip, drawn up so that its knee is bent and
 * its toes point down, and it swings back from the way the mech goes. The
 * swing itself, with its lateness, is worked out in src/stage/flightwork.ts.
 */

/** How one leg hangs at rest. The two differ, or they would hang like a doll's. */
interface Hang {
  /** The share of its length between hip and ankle: the less, the more its knee bends. */
  readonly reach: number;
  /** How far ahead of the hip it hangs, in radians. */
  readonly ahead: number;
}

const HANG: Readonly<Record<Side, Hang>> = {
  left: { reach: 0.66, ahead: 0.3 },
  right: { reach: 0.77, ahead: -0.16 },
};

/** A leg that has nothing under it hangs nearly straight, but never locks. */
const DEAD_REACH = 0.93;

/** How much of its length a leg has left when it is drawn right up, and how far its knee comes forward then. */
const TUCKED = { reach: 0.46, ahead: 0.75 } as const;
/** The furthest a leg swings on its hip, ahead and behind, in radians: past that it would go through the body. */
const SWINGS = { ahead: 1.35, behind: 1.5 } as const;

/** How much straighter a leg gets for each radian it swings ahead: going backward it braces, rather than sit. */
const BRACE = 0.36;

/** How far out the legs hang, in radians. */
const SPLAY = 0.13;

/** How far the toes point down at rest, and how much more for each radian the leg trails. */
const TOES = {
  rest: 0.34,
  trail: 0.85,
  most: 1.15,
  least: -0.75,
  thrown: 0.9,
  tucked: 0.5,
} as const;

/** How far a foot rolls over for each radian its leg swings to the side. */
const ROLL = 0.8;

/** Which way a hanging foot is turned: about the mech's own x, and about its z. */
export interface FootTurn {
  pitch: number;
  roll: number;
}

/**
 * Writes where the ankle of a flying mech's leg is, for a hip at `hip`, and
 * how its foot is turned. Both are in the directions the legs face.
 */
export function hangLeg(
  ankle: Vector3,
  turn: FootTurn,
  legs: LegsSpec,
  hip: Vector3,
  side: Side,
  flight: FlightMotion,
): void {
  const { ahead, across, dead, throwAhead, throwAcross, tuck } = flight.legs[side];
  const hang = HANG[side];
  const up = Math.max(0, tuck);
  const straight = Math.max(dead, -tuck);
  // Behind it there is room to trail, and ahead of it hardly any.
  const own = hang.ahead * (1 - straight) + (ahead > 0 ? ahead * 0.55 : ahead);
  const thrown = own + throwAhead + up * TUCKED.ahead;
  const swing = Math.max(-SWINGS.behind, Math.min(SWINGS.ahead, thrown));
  const out = SIDE_SIGN[side] * SPLAY * (1 + Math.min(0, tuck)) + across + throwAcross;
  const drawn = Math.min(DEAD_REACH, hang.reach + Math.max(0, ahead) * BRACE);
  const reach =
    drawn + (DEAD_REACH - drawn) * straight + (TUCKED.reach - drawn) * up * (1 - straight);
  const length = (legs.thigh + legs.shin) * reach;
  ankle.set(Math.sin(out), -Math.cos(out) * Math.cos(swing), Math.cos(out) * Math.sin(swing));
  ankle.setLength(length).add(hip);
  const toes = TOES.rest - ahead * TOES.trail;
  turn.pitch = Math.max(TOES.least, Math.min(TOES.most, toes)) * (1 - dead * 0.3);
  turn.roll = across * ROLL;
  // A foot goes with a leg that is thrown about, so that its sole is still what faces the push.
  turn.pitch -= throwAhead * TOES.thrown - up * TOES.tucked;
}
