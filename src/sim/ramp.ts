import { GEAR_SLOTS, type PerSlot } from './slots';
import { stepsIn } from './time';
import type { GunSettings, Weapon } from './weapon';

/**
 * An arm that fires faster the longer you hold the trigger (Phase 12: its
 * `ramp`), past the rate it starts at, and slows your walk as it does. A
 * spin-up climbs in the same way, but only up to its arm's own rate.
 */
export interface RampSettings {
  /** How long the trigger must be held for the most of it... */
  readonly upMs: number;
  /** ...and how long it takes to be gone again. */
  readonly downMs: number;
  /** How many times its fire rate the arm then has. */
  readonly rate: number;
  /** The share of its speed the mech then walks at. */
  readonly walkShare: number;
}

/** A climb from 0 to 1 one step on: up while the arm fires, down while it does not. */
export function climbed(
  share: number,
  firing: boolean,
  { upMs, downMs }: Pick<RampSettings, 'upMs' | 'downMs'>,
): number {
  const steps = stepsIn(firing ? upMs : downMs);
  const change = steps > 0 ? 1 / steps : 1;
  return firing ? Math.min(1, share + change) : Math.max(0, share - change);
}

/** How many times its fire rate an arm has, this far up its ramp. */
export const rampRate = (ramp: RampSettings | undefined, share: number): number =>
  ramp ? 1 + (ramp.rate - 1) * share : 1;

/** The share of its speed the mech walks at with its arms as far up as they are. Two slow it no more than one. */
export function rampPace(weapon: Weapon, guns: PerSlot<GunSettings | null>): number {
  let pace = 1;
  for (const slot of GEAR_SLOTS) {
    const ramp = guns[slot]?.ramp;
    if (ramp) pace = Math.min(pace, 1 - (1 - ramp.walkShare) * weapon.guns[slot].ramp);
  }
  return pace;
}
