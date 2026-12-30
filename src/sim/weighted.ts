import type { Rng } from './rng';

/**
 * Picks a place in a list of weights: a weight of 2 comes up twice as often
 * as a 1, and a 0 never. It draws from `rng` once, whatever the weights, and
 * returns -1 when none is above 0.
 */
export function pickWeighted(rng: Rng, weights: readonly number[]): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let left = rng.next() * total;
  let last = -1;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] <= 0) continue;
    last = i;
    left -= weights[i];
    if (left < 0) break;
  }
  // Rounding can leave a hair over at the end, which goes to the last one.
  return last;
}
