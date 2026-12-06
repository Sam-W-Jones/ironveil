/**
 * Seeded random numbers for the simulation (architecture rule 2).
 * Everything random in src/sim must come from an Rng made here, so the same
 * seed and the same inputs always produce the same run.
 *
 * The generator is mulberry32: 32 bits of state, fast and small. The odd
 * constants below are part of the algorithm, not tuning values.
 */

/** Largest valid seed: seeds are whole numbers from 0 to 2^32 - 1. */
export const MAX_SEED = 0xffff_ffff;

export interface Rng {
  /** A float in [0, 1). */
  next(): number;
  /** A whole number from min to max, both included. Both must be integers. */
  int(min: number, max: number): number;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };

  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
  };
}

/**
 * Reads a seed typed by a person, for example from the URL.
 * Returns null unless the text is a whole number from 0 to MAX_SEED.
 */
export function parseSeed(text: string | null): number | null {
  if (text === null || !/^\d{1,10}$/.test(text)) return null;
  const seed = Number(text);
  return seed <= MAX_SEED ? seed : null;
}
