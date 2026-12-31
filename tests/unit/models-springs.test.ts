import { describe, expect, it } from 'vitest';
import { Spring, StepClock, Sway } from '../../src/models/springs';

/** The springs a body in motion hangs on (plan, Phase 11). */

/** Where a spring is after `seconds` at so many frames a second, pulled hard and hardly damped. */
function after(seconds: number, fps: number): number {
  const [clock, spring] = [new StepClock(), new Spring()];
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    const steps = clock.count(1 / fps);
    for (let k = 0; k < steps; k++) spring.step(1, 26, 0.13);
  }
  return spring.seen(clock.left);
}

describe('a spring', () => {
  it('is in the same place at 30, 60, 144 and 240 frames a second', () => {
    for (const seconds of [0.5, 1, 1.5])
      for (const fps of [30, 144, 240])
        expect(after(seconds, fps)).toBeCloseTo(after(seconds, 60), 6);
  });

  it('never blows up, however long a frame is', () => {
    const [clock, spring] = [new StepClock(), new Spring()];
    for (let i = 0; i < 30; i++) {
      for (let k = clock.count(1 / 3); k > 0; k--) spring.step(i % 2, 60, 0.1);
      expect(Math.abs(spring.at)).toBeLessThan(3);
    }
  });

  it('goes a little past where it is pulled to, and comes to rest there', () => {
    const spring = new Spring();
    let most = 0;
    for (let i = 0; i < 480; i++) {
      spring.step(1, 14, 0.4);
      most = Math.max(most, spring.at);
    }
    expect(most).toBeGreaterThan(1.1);
    expect(most).toBeLessThan(1.6);
    expect(spring.at).toBeCloseTo(1, 3);
  });

  it('is never knocked faster than the most it is given', () => {
    const sway = new Sway();
    for (let i = 0; i < 100; i++) sway.knock(5, -5, 12);
    expect(sway.x.speed).toBe(12);
    expect(sway.z.speed).toBe(-12);
  });
});
