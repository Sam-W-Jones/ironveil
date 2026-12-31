import type { Tuning } from '../config/tuning';
import type { Enemy } from './enemy';
import { stepsIn } from './time';

/**
 * A burning shot (Phase 12: a pattern's `burns`): the longer your bullets
 * stay on one enemy, the more each does. A hit that comes soon after the last
 * adds to its burn, and a gap lets it die down at once.
 */

type Rules = Pick<Tuning['enemies'], 'burnGapMs' | 'burnMost'>;

/** Whether it was hit so lately that a burning shot now would add to its burn. */
const isLit = ({ sinceHit }: Pick<Enemy, 'sinceHit'>, { burnGapMs }: Rules): boolean =>
  sinceHit !== null && sinceHit <= stepsIn(burnGapMs);

/** How far an enemy has got to the most a burning shot does to it, from 0 to 1. */
export const burningShare = (enemy: Pick<Enemy, 'burn' | 'sinceHit'>, rules: Rules): number =>
  isLit(enemy, rules) ? Math.min(1, enemy.burn / Math.max(1, rules.burnMost)) : 0;

/** Puts its burn out after a gap, or a hit of another arm would light all of it again. */
export function letDie(enemy: Enemy, rules: Rules): void {
  if (enemy.burn > 0 && !isLit(enemy, rules)) enemy.burn = 0;
}

/** Counts a burning hit on `enemy` and says how much more than its own damage the bullet does. Call it before harm, which resets sinceHit. */
export function burnDamage(enemy: Enemy, each: number, rules: Rules): number {
  enemy.burn = isLit(enemy, rules) ? Math.min(rules.burnMost, enemy.burn + 1) : 0;
  return each * enemy.burn;
}
