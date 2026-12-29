/** The largest value the generator's state can hold, plus one: a prime, so the sequence never gets stuck. */
const MODULUS = 2147483647;

/**
 * The seeded generator behind a model's small variations: which panels are
 * split, how deep they sit and where the bolts go. A model must come out the
 * same every time it is built, so nothing in src/models that shapes one may
 * use Math.random. It is separate from src/sim/rng.ts, so drawing a mech can
 * never change what the simulation does next.
 */
export class ModelRandom {
  private state = 0;

  constructor(seed: number) {
    this.reseed(seed);
  }

  /** Starts the sequence again from `seed`. */
  reseed(seed: number): void {
    this.state = seed * 7919 + 13;
  }

  /** The next number, from 0 up to 1. */
  next(): number {
    this.state = (this.state * 16807) % MODULUS;
    return this.state / MODULUS;
  }
}
