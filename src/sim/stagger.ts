import { isElite, type Enemy } from './enemy';
import { stepsIn } from './time';
import { dropAttack } from './windups';

/**
 * Stagger (plan, Phase 12): a melee hit stops a small enemy for a moment. It
 * loses what it was about to do, neither moves nor fires, and its touch does
 * nothing. Elites, bosses and pairs take no notice.
 */

/** Whether a melee hit staggers it. */
export const isSmall = (enemy: Enemy): boolean =>
  !isElite(enemy) && enemy.def.rank !== 'boss' && enemy.pair === null;

/** Staggers an enemy for so long, if it is small. While it lasts it takes `frail` times the damage from everything. */
export function stagger(enemy: Enemy, ms: number, frail = 1): void {
  const steps = Math.ceil(stepsIn(ms));
  if (steps <= 0 || !isSmall(enemy)) return;
  if (enemy.attack) dropAttack(enemy);
  enemy.stagger = Math.max(enemy.stagger, steps);
  enemy.frail = Math.max(enemy.frail, frail);
}

export const isStaggered = (enemy: Enemy): boolean => enemy.stagger > 0;

/** One step of it. Returns whether the enemy is still held by it in this step. */
export function stepStagger(enemy: Enemy): boolean {
  if (enemy.stagger <= 0) return false;
  enemy.stagger -= 1;
  if (enemy.stagger === 0) enemy.frail = 1;
  return true;
}
