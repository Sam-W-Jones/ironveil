import { CLIMBING, FALL_AT, SPUN, type Act } from '../acting';
import { lateGo, mix, settle, shiver, shock, smooth, span, through } from '../curve';
import {
  BRAKING,
  DROPPING,
  FALLING,
  flowStance,
  mixStance,
  PLUNGING,
  STANDING,
  THROWN,
  TIPPING,
  TUCKED,
  type Stance,
} from '../stance';
import type { Cues } from '../timeline';

/**
 * How the mech falls. Nothing holds it but the air: its head leads each turn and its legs come after,
 * the air drags at whatever sticks out of it, and short burns on one side and the other keep it straight.
 */

/** How far it rolls off its line before a burn turns it back, in radians, and how many beats that takes there and back. */
const SWAY = 0.12;
const SWAYS = 2.6;
/** How far behind the body its legs and its arms swing, in beats. */
const LAGS = { arms: 0.22, legs: 0.5 } as const;

/** One movement after another, each from where the last one has it: `from` and `to` are when. */
interface Move {
  readonly to: Stance;
  readonly from: number;
  readonly by: number;
  readonly legsFirst?: boolean;
}

const was: Stance = { ...STANDING };
const now: Stance = { ...STANDING };

export function falls(
  out: Act,
  ms: number,
  flow: number,
  cues: Cues,
  side: 1 | -1,
  still: boolean,
): void {
  const { beat, tip, burn, cloud, clear, brake, end, shots } = cues;
  const { over, air, under } = shots;
  Object.assign(out, { cradle: 1, left: 0, right: 0, eyes: 1 });
  out.z = FALL_AT;

  // How it lies: up over the top, down on to its face, and then right round until its feet are under it.
  const tips = over.to - tip;
  const deep = air.to - air.from;
  out.pitch = through(ms, [
    [tip, CLIMBING],
    [tip + tips * 0.18, 0.95],
    [tip + tips * 0.5, 1.46],
    [tip + tips * 0.82, 1.92],
    [air.from + deep * 0.1, 1.82],
    [air.from + deep * 0.6, 1.88],
    [under.from, 1.98],
    [mix(clear, brake, 0.2), 1.86],
    [mix(clear, brake, 0.58), 0.95],
    [brake - beat * 0.3, 0.02],
    [brake + beat * 0.3, -0.2],
    [brake + beat * 1.2, -0.05],
    [end, -0.09],
  ]);

  const { stance } = out;
  const moves: readonly Move[] = [
    { to: FALLING, from: tip + tips * 0.34, by: tip + tips * 0.98 },
    { to: PLUNGING, from: air.from + deep * 0.04, by: air.from + deep * 0.5 },
    { to: TUCKED, from: clear, by: mix(clear, brake, 0.5) },
    { to: DROPPING, from: mix(clear, brake, 0.44), by: brake, legsFirst: true },
  ];
  Object.assign(stance, THROWN);
  loosen(out, ms, cues);
  for (const { to, from, by, legsFirst } of moves) {
    if (ms <= from) break;
    Object.assign(was, stance);
    flowStance(stance, was, to, span(ms, from, by), legsFirst);
  }
  // The burn takes hold of its legs first: they give, and then push out against it.
  const load = span(ms, brake - beat * 0.06, brake + beat * 0.9);
  if (load > 0) {
    Object.assign(was, stance);
    mixStance(now, DROPPING, BRAKING, 1 - 0.4 * smooth(span(ms, brake + beat * 0.6, end)));
    flowStance(stance, was, now, load, true);
  }

  // It falls with its fire out. Then all of it burns against the fall.
  out.thrust =
    settle(span(ms, brake - 30, brake + beat * 0.3), 2) *
    (1.25 + 0.25 * lateGo(span(ms, brake, end), 1.5));
  sway(out, ms, cues, side);
  out.heat =
    smooth(span(ms, burn, burn + beat * 1.7)) * (1 - smooth(span(ms, cloud, cloud + beat * 1.1)));
  // It is stopped in the air before the camera is.
  out.y =
    3.4 * settle(span(ms, brake, brake + beat * 0.8), 2) -
    2.2 * smooth(span(ms, brake + beat * 0.7, end));

  const lying = Math.max(0, Math.sin(out.pitch));
  const thick =
    0.25 * smooth(span(ms, tip, over.to)) +
    0.75 * smooth(span(ms, burn, burn + beat * 1.5)) -
    0.35 * smooth(span(ms, clear, clear + beat));
  drag(out, lying, thick);
  if (!still) tremble(out, flow / 1000, thick + 0.9 * shock(ms, brake, beat * 1.6, 60));
}

/** Once it is thrown clear it begins to give, long before it tips over: from out of the ship on, nothing on it is held still. */
export function loosen({ stance }: Act, ms: number, { muzzle, tip, beat, shots }: Cues): void {
  const share = span(ms, muzzle + beat * 0.8, tip + (shots.over.to - tip) * 0.42);
  if (share <= 0) return;
  Object.assign(was, stance);
  flowStance(stance, was, TIPPING, share);
}

/** It rolls off its line one way, and a burn on that side brings it back, and so on. */
function sway(out: Act, ms: number, cues: Cues, side: 1 | -1): void {
  const { beat, tip, clear, brake, shots } = cues;
  const from = tip + beat * 1.4;
  const much =
    smooth(span(ms, from, from + beat)) * (1 - 0.85 * smooth(span(ms, brake - beat, brake)));
  const at = (late: number): number =>
    much * Math.sin((((ms - from) / beat - late) / SWAYS) * Math.PI * 2) * side;
  const off = at(0);
  out.roll = SWAY * off;
  // What is left of its spin is taken off, and it goes on rocking a little about its length.
  out.spin =
    -side * SPUN * (1 - smooth(span(ms, tip - beat * 0.2, tip + beat * 2))) + 0.11 * at(0.65);
  out.x = 0.5 * at(0.35);
  const { stance } = out;
  const [arms, legs] = [at(LAGS.arms), at(LAGS.legs)];
  stance.leftOut += 9 * arms;
  stance.rightOut -= 9 * arms;
  stance.leftSide += 4 * legs;
  stance.rightSide -= 4 * legs;
  stance.leftAhead += 5 * at(LAGS.legs + 0.3);
  stance.rightAhead -= 5 * at(LAGS.legs + 0.3);
  stance.chestTip -= 5 * at(-0.2);
  // It burns where it has gone furthest off, on the side it has gone to; below the cloud one more turns it over.
  const turns = clear + beat * 0.3;
  out.push =
    ms < shots.air.to
      ? Math.sign(off) * smooth(span(Math.abs(off), 0.74, 0.96))
      : side *
        smooth(span(ms, turns, turns + 60)) *
        (1 - smooth(span(ms, turns + beat * 0.5, turns + beat * 0.8)));
}

/** What the air drags after it: `lying` is how far its back is turned from where it falls to. */
function drag(out: Act, lying: number, thick: number): void {
  const { loose } = out;
  loose.pack = 0.05 * lying * thick;
  loose.whip = 0.32 * lying * thick;
  loose.trail = 2.1 * lying * Math.min(1, thick * 2);
  loose.tuck = 0.34 * lying + 0.2 * Math.max(0, out.thrust - 1);
}

/** Its limbs and its plates shake in the air, by how thick that is. */
function tremble({ stance, loose }: Act, time: number, thick: number): void {
  const by = Math.min(1.3, Math.max(0, thick));
  const shake = (salt: number): number => shiver(time, salt, 0.55) * by;
  stance.leftRaise += 2.4 * shake(3);
  stance.rightRaise += 2.4 * shake(4);
  stance.leftOut += 1.8 * shake(5);
  stance.rightOut += 1.8 * shake(6);
  stance.leftBend += 2.2 * shake(7);
  stance.rightBend += 2.2 * shake(8);
  stance.leftAhead += 1.7 * shake(9);
  stance.rightAhead += 1.7 * shake(10);
  stance.leftToe += 3 * shake(11);
  stance.rightToe += 3 * shake(12);
  stance.headNod += 1.1 * shake(13);
  stance.chestTip += 0.6 * shake(14);
  loose.pack += 0.035 * shake(15);
  loose.whip += 0.13 * shake(16);
  loose.whipSide += 0.1 * shake(17);
  loose.leftPlate = 0.05 * by * (0.6 + shiver(time, 18, 0.8));
  loose.rightPlate = 0.05 * by * (0.6 + shiver(time, 19, 0.8));
  loose.trail += 0.22 * shake(20);
}
