import { describe, expect, it } from 'vitest';
import { ease, openShare } from '../../src/bay/motion';
import { defaultTuning } from '../../src/config/tuning';
import type { Refit } from '../../src/sim/refit';

const settings = { ...defaultTuning().refit, zoomMs: 300 };
const refit = (age: number, closing: number | null = null): Refit => ({
  selected: 'core',
  salvageId: null,
  asked: null,
  age,
  closing,
});

describe('the bay’s motion', () => {
  it('opens over the zoom time, 300 ms, and stays open', () => {
    expect(openShare(refit(0), settings, 0)).toBe(0);
    expect(openShare(refit(9), settings, 0)).toBeCloseTo(0.5, 9);
    expect(openShare(refit(17), settings, 1)).toBe(1);
    expect(openShare(refit(500), settings, 0.5)).toBe(1);
  });

  it('closes over the same time', () => {
    expect(openShare(refit(100, 0), settings, 0)).toBe(1);
    expect(openShare(refit(109, 9), settings, 0)).toBeCloseTo(0.5, 9);
    expect(openShare(refit(118, 18), settings, 0)).toBe(0);
  });

  it('closes from however far open it was, without a jump', () => {
    // Left in its sixth step, a third of the way open.
    const before = openShare(refit(5), settings, 1);
    const after = openShare(refit(6, 0), settings, 0);
    expect(after).toBeCloseTo(before, 9);
    expect(openShare(refit(12, 6), settings, 0)).toBeCloseTo(0, 9);
  });

  it('opens and closes at once with no zoom time', () => {
    const now = { ...settings, zoomMs: 0 };
    expect(openShare(refit(0), now, 0)).toBe(1);
    expect(openShare(refit(1, 0), now, 0)).toBe(0);
  });

  it('eases between its ends', () => {
    expect([ease(0), ease(0.5), ease(1)]).toEqual([0, 0.5, 1]);
  });
});
