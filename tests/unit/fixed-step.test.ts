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
  it('runs exactly one step per frame at 60 Hz, and draws it as it is', () => {
    const clock = new FixedStepClock(STEP_MS);
    for (let i = 0; i < 600; i++) {
      expect(clock.advance(1000 / 60, SETTINGS)).toBe(1);
      expect(clock.alpha).toBeCloseTo(1);
    }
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

  it('draws the newest step after dropping a backlog', () => {
    const clock = new FixedStepClock(STEP_MS);
    clock.advance(1000 + STEP_MS / 2, SETTINGS);
    expect(clock.alpha).toBe(1);
  });

  it('runs nothing for a zero or negative gap', () => {
    expect(stepsFor([0, -5])).toEqual([0, 0]);
  });

  it('runs a step as soon as any time passes, so the newest step is never behind', () => {
    expect(stepsFor([1])).toEqual([1]);
    expect(stepsFor([1, 1, 1])).toEqual([1, 0, 0]);
  });

  it('reports where the present falls between the last two steps', () => {
    // At 120 Hz the first frame runs a step that reaches half a frame into
    // the future, so the present is halfway to it. The next frame catches up.
    const clock = new FixedStepClock(STEP_MS);
    expect(clock.advance(1000 / 120, SETTINGS)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.5);
    expect(clock.advance(1000 / 120, SETTINGS)).toBe(0);
    expect(clock.alpha).toBeCloseTo(1);
    expect(clock.advance(1000 / 120, SETTINGS)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.5);
  });

  it('forgets the time it ran ahead on reset', () => {
    const clock = new FixedStepClock(STEP_MS);
    clock.advance(1000 / 120, SETTINGS);
    clock.reset();
    expect(clock.alpha).toBe(1);
    expect(clock.advance(1000 / 120, SETTINGS)).toBe(1);
  });
});
