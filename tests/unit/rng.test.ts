import { describe, expect, it } from 'vitest';
import { createRng, MAX_SEED, parseSeed } from '../../src/sim/rng';

const draws = (seed: number, count: number): number[] => {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng.next());
};

describe('createRng', () => {
  it('gives the same sequence for the same seed', () => {
    for (const seed of [0, 1, 42, MAX_SEED]) {
      expect(draws(seed, 1000)).toEqual(draws(seed, 1000));
    }
  });

  it('gives different values for seeds 1 and 2', () => {
    expect(draws(1, 10)).not.toEqual(draws(2, 10));
  });

  it('matches known values for seed 42', () => {
    // Locks the algorithm: if these change, every saved seed and replay changes too.
    // Values checked against the published mulberry32 reference implementation.
    expect(draws(42, 5)).toEqual([
      0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693,
      0.17481389874592423,
    ]);
  });

  it('keeps next() in [0, 1)', () => {
    for (const value of draws(7, 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('compares equal as an object to a twin, and unequal once one draws', () => {
    // The determinism tests compare whole worlds with toEqual, which only works
    // if the generator's state is visible rather than hidden in a closure.
    const a = createRng(42);
    const b = createRng(42);
    expect(a).toEqual(b);
    a.next();
    expect(a).not.toEqual(b);
    b.next();
    expect(a).toEqual(b);
  });

  it('keeps int() within both bounds and reaches each end', () => {
    const rng = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 10_000; i++) {
      const value = rng.int(-2, 3);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(-2);
      expect(value).toBeLessThanOrEqual(3);
      seen.add(value);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2, 3]);
  });
});

describe('parseSeed', () => {
  it.each([
    ['0', 0],
    ['42', 42],
    ['007', 7],
    ['4294967295', MAX_SEED],
  ])('accepts %j', (text, seed) => {
    expect(parseSeed(text)).toBe(seed);
  });

  it.each([null, '', '-1', '1.5', '1e3', ' 42', '42abc', 'abc', '4294967296', '99999999999'])(
    'rejects %j',
    (text) => {
      expect(parseSeed(text)).toBeNull();
    },
  );
});
