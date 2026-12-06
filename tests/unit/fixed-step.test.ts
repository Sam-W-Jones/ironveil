import { describe, expect, it } from 'vitest';
import { FixedStepClock, type ClockSettings } from '../../src/game/fixedStep';
import { STEP_MS } from '../../src/sim/time';

const SETTINGS: ClockSettings = { maxStepsPerFrame: 4, snapMs: 1 };

/** Feeds frame gaps to a fresh clock and returns the steps run for each. */
function stepsFor(frames: number[], settings = SETTINGS): number[] {
  const clock = new FixedStepClock(STEP_MS);
  return frames.map((ms) => clock.advance(ms, settings));
}

const total = (steps: number[]) => steps.reduce((a, b) => a + b, 0);

describe('FixedStepClock', () => {
  it('runs exactly one step per frame at 60 Hz', () => {
    expect(stepsFor(Array(600).fill(1000 / 60))).toEqual(Array(600).fill(1));
  });

  it('hides small timer jitter at 60 Hz', () => {
    const jittery = Array.from({ length: 600 }, (_, i) => (i % 2 ? 16.2 : 17.1));
    expect(stepsFor(jittery)).toEqual(Array(600).fill(1));
  });

  it.each([75, 90, 100, 120, 144, 165, 240])(
    'runs exactly 60 steps in one second at %i Hz',
    (hz) => {
      expect(total(stepsFor(Array(hz).fill(1000 / hz)))).toBe(60);
    },
  );

  it('catches up after a slow frame, but never more than the cap', () => {
    expect(stepsFor([50])).toEqual([3]);
    expect(stepsFor([100])).toEqual([4]);
  });

  it('drops time beyond the cap instead of saving it', () => {
    // A 1 s stall is 60 steps' worth: 4 run, and the backlog is not carried
    // into the following frames.
    expect(stepsFor([1000, 1000 / 60, 1000 / 60])).toEqual([4, 1, 1]);
    expect(stepsFor([1000], { ...SETTINGS, maxStepsPerFrame: 2 })).toEqual([2]);
  });

  it('keeps the part-step left over after dropping a backlog', () => {
    const clock = new FixedStepClock(STEP_MS);
    clock.advance(1000 + STEP_MS / 2, SETTINGS);
    expect(clock.alpha).toBeCloseTo(0.5);
  });

  it('runs nothing for a zero or negative gap', () => {
    expect(stepsFor([0, -5])).toEqual([0, 0]);
  });

  it('reports how far it is between steps, and forgets it on reset', () => {
    const clock = new FixedStepClock(STEP_MS);
    expect(clock.advance(1000 / 120, SETTINGS)).toBe(0);
    expect(clock.alpha).toBeCloseTo(0.5);
    clock.reset();
    expect(clock.alpha).toBe(0);
    expect(clock.advance(1000 / 120, SETTINGS)).toBe(0);
  });
});
