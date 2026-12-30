import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { NO_THREAT, rulesAt } from '../../src/sim/threat';

const { threats } = loadBuiltInContent();

describe('the threat levels', () => {
  it('are eight, and each adds to those before', () => {
    expect(threats.length).toBe(8);
    for (let level = 1; level <= threats.length; level++) {
      const before = rulesAt(threats, level - 1);
      const now = rulesAt(threats, level);
      const { adds } = threats[level - 1]!;
      expect(now, `level ${level}`).toEqual({ ...before, ...adds });
      expect(now, `level ${level} changes something`).not.toEqual(before);
    }
  });

  it('change nothing at level 0, and stop at the last', () => {
    expect(rulesAt(threats, 0)).toEqual(NO_THREAT);
    expect(rulesAt(threats, 99)).toEqual(rulesAt(threats, 8));
  });

  it('are none for a level below 0 or no number, as a damaged save may hold', () => {
    expect(rulesAt(threats, -1)).toEqual(NO_THREAT);
    expect(rulesAt(threats, Number.NaN)).toEqual(NO_THREAT);
  });
});
