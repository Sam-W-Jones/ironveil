import { stepsIn } from './time';
import type { World } from './world';

/**
 * Grazes (plan, Phase 8): an enemy bullet that passes close by your hitbox and
 * misses sheds some heat and speeds your back part's recharge, so that going
 * near one can be worth it. graze in runTuning.ts has the numbers.
 */

/** One near miss, for the stage to show: where the bullet was, and how many steps ago. */
export interface Graze {
  readonly x: number;
  readonly y: number;
  /** Steps since it passed: 0 in the step it did. */
  age: number;
}

/** Counts and pays for the step's near misses, and forgets those that have been shown. */
export function stepGrazes({ grazes, tuning }: World): void {
  for (const graze of grazes) graze.age += 1;
  const shown = stepsIn(tuning.graze.sparkMs);
  while (grazes.length > 0 && grazes[0].age > shown) grazes.shift();
}
