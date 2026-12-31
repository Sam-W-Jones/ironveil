import type { Tuning } from '../config/tuning';
import type { Enemy } from './enemy';
import { stepsIn } from './time';

/**
 * A burning shot (Phase 12: a pattern's `burns`): the longer your bullets
 * stay on one enemy, the more each does. A hit that comes soon after the last
 * adds to its burn, and a gap lets it die down at once.
 */

/** Counts a burning hit on `enemy` and says how much more than its own damage the bullet does. Call it before harm, which resets sinceHit. */
export function burnDamage(
  enemy: Enemy,
  each: number,
  { burnGapMs, burnMost }: Pick<Tuning['enemies'], 'burnGapMs' | 'burnMost'>,
): number {
  const lit = enemy.sinceHit !== null && enemy.sinceHit <= stepsIn(burnGapMs);
  enemy.burn = lit ? Math.min(burnMost, enemy.burn + 1) : 0;
  return each * enemy.burn;
}
