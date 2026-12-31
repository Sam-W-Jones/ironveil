import { stepsIn } from './time';
import { GEAR_SLOTS, type PerSlot } from './slots';
import type { GunSettings, Weapon } from './weapon';

/**
 * An arm that leaves you untouchable (Phase 12: an arm's `untouchedMs`): for
 * that long after each of its shots or sweeps, nothing hurts you. A blade that
 * carries you forward with each cut uses it, so the lunge is safe.
 */
export function isUntouched(
  weapon: Weapon,
  guns: PerSlot<Pick<GunSettings, 'untouchedMs'> | null>,
): boolean {
  for (const slot of GEAR_SLOTS) {
    const ms = guns[slot]?.untouchedMs;
    const since = weapon.guns[slot].sinceShot;
    if (ms !== undefined && since !== null && since < stepsIn(ms)) return true;
  }
  return false;
}
