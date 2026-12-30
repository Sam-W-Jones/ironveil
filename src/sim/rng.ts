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

/**
 * A class rather than a closure, so its whole state is one visible field.
 * Tests can then compare two worlds, generator included, with toEqual.
 */
export class Rng {
  /** The generator's entire state. Only next() should change it. */
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** A float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  }

  /** A whole number from min to max, both included. Both must be integers. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
}

export function createRng(seed: number): Rng {
  return new Rng(seed);
}

/**
 * What a run's own generators are for. The world's main generator is used by
 * everything in a fight, so how you fight changes what it gives next. What
 * must not depend on that, such as the next sector's map, gets a generator of
 * its own from streamRng.
 */
export const STREAM = {
  map: 1,
  offers: 2,
  loot: 3,
  phantoms: 4,
  fights: 5,
  prizes: 6,
  turns: 7,
  crowns: 8,
  mods: 9,
} as const;

/**
 * A separate generator for one purpose in a run, such as the map of sector
 * `index`. It depends on the run's seed, the purpose and the index only.
 */
export function streamRng(seed: number, stream: number, index: number): Rng {
  // Three generators' worth of mixing, so neighbouring seeds and indexes
  // start far apart.
  const mix = (value: number): number => new Rng(value).int(0, MAX_SEED);
  return new Rng(mix(mix(mix(seed) ^ stream) ^ index));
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
