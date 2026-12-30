import type { Enemy } from '../sim/enemies';
import { isSigning } from '../sim/pair';

/** How fast a boss's lights swell between two phases: about two a second. */
const SWELL = 7;

/**
 * How bright an enemy's lights swell, from 0 to 1, to say that it is about to
 * change what it does: a boss between two phases, whom nothing hurts, or a pair
 * about to change places. With flashes off they are steady. Anything else that needs a sign beforehand
 * belongs here: see telegraphs.ts for those drawn on the floor.
 */
export function swellOf(enemy: Enemy, time: number, flashes: boolean): number {
  if (enemy.pause <= 0 && !isSigning(enemy)) return 0;
  return flashes ? Math.sin(time * SWELL) ** 2 : 1;
}
