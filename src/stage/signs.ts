import type { Enemy } from '../sim/enemies';

/** How fast a boss's lights swell between two phases: about two a second. */
const SWELL = 7;

/**
 * How bright an enemy's lights swell, from 0 to 1, to say that it is about to
 * change what it does: a boss between two phases, whom nothing hurts. With
 * flashes off they are steady. Anything else that needs a sign beforehand
 * belongs here: see telegraphs.ts for those drawn on the floor.
 */
export function swellOf({ pause }: Enemy, time: number, flashes: boolean): number {
  if (pause <= 0) return 0;
  return flashes ? Math.sin(time * SWELL) ** 2 : 1;
}
