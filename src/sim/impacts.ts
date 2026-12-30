import type { World } from './world';

/**
 * Where shots have just struck something solid (plan, Phase 9), for the stage
 * to throw chips from and to mark. Nothing in the simulation reads them.
 */
export interface Impact {
  readonly x: number;
  readonly y: number;
  /** The way the shot was going, in radians. */
  readonly angle: number;
  readonly side: 'player' | 'enemy';
  /** Steps since: 0 in the step it struck. */
  age: number;
}

/** More than this many in one step are not worth showing. */
export const MOST_IMPACTS = 32;

/** The steps one is kept: a slow frame may take in several steps, and must not miss any. */
const KEPT = 6;

/** Ages them, and forgets those every frame has had time to see. */
export function ageImpacts({ impacts }: World): void {
  for (const impact of impacts) impact.age += 1;
  let old = 0;
  while (old < impacts.length && impacts[old].age > KEPT) old += 1;
  impacts.splice(0, old);
}
