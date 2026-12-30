import { Vector3 } from 'three';
import { stepsIn } from '../sim/time';
import type { SparkBurst } from './sparks';
import type { Moment } from './moment';

/** Small helpers of how your mech is shown, shared by the files that draw it. */

export const UP = new Vector3(0, 1, 0);

/** How long an arm takes to come back from a blow, in steps. */
const SWING_BACK = 12;

/** How far through a blow an arm is, as its motion wants it: wound back, carried through, then back to rest. */
export function swingOf(age: number | null, ms: number | undefined): number {
  if (age === null || ms === undefined) return 0;
  const cut = Math.max(1, stepsIn(ms));
  if (age < cut) return 0.8 - 1.8 * (age / cut);
  return -Math.max(0, 1 - (age - cut) / SWING_BACK);
}

/** The sparks a hit on you throws. */
export const hurtSparks = (look: Moment['tuning']['sparks']): SparkBurst => ({
  count: look.hurt,
  along: UP,
  spread: 0.9,
  speed: look.speed,
  life: look.lifeMs / 1000,
  width: look.size,
  colour: look.hotColor,
  strength: 3,
});
