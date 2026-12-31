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
/** The furthest a leg swings on its hip, ahead, ahead with its knee drawn up, and behind, in radians: past that it would go through the body. */
const SWINGS = { ahead: 1.08, drawn: 1.35, behind: 1.5 } as const;

/**
 * Going backward, or stopping, both legs are out ahead and brace against it,
 * rather than sit: `by` radians ahead they are at their longest, with no more
 * than `apart` of what is usually between them, and `together` of their splay
 * gone. A knee drawn up there would hide the gun behind it.
 */
const BRACE = { by: 0.75, reach: 0.9, apart: 0.3, together: 1.7 } as const;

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
  const goes = (ahead > 0 ? ahead * 0.55 : ahead) + throwAhead;
  const braced = Math.max(0, Math.min(1, goes / BRACE.by)) * (1 - up);
  const own = hang.ahead * (1 - straight) * (1 - braced * (1 - BRACE.apart));
  const most = SWINGS.ahead + (SWINGS.drawn - SWINGS.ahead) * up;
  const swing = Math.max(-SWINGS.behind, Math.min(most, own + goes + up * TUCKED.ahead));
  const splay = SPLAY * (1 + Math.min(0, tuck)) * (1 - braced * BRACE.together);
  const out = SIDE_SIGN[side] * splay + across + throwAcross;
  const drawn = hang.reach + (BRACE.reach - hang.reach) * braced;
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
