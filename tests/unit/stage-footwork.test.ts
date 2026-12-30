import { describe, expect, it } from 'vitest';
import { createMotion } from '../../src/models/motion';
import { Footwork, turnBetween, type FootworkSettings } from '../../src/stage/footwork';

const settings: FootworkSettings = {
  cadence: 2.6,
  turnTime: 0.07,
  lean: 0.16,
  leanTime: 0.09,
  flies: false,
};
const DT = 1 / 60;
const longest = (): number => 10;

/** Walks for a second at (vx, vz) model units a second, aiming along `aim`. */
function walkFor(feet: Footwork, vx: number, vz: number, aim: number, look = settings) {
  const motion = createMotion();
  for (let i = 0; i < 60; i++) feet.step(motion, vx * DT, vz * DT, aim, DT, longest, look);
  return motion;
}

describe('turnBetween', () => {
  it('takes the short way round', () => {
    expect(turnBetween(3, -3)).toBeCloseTo(Math.PI * 2 - 6, 9);
    expect(turnBetween(-3, 3)).toBeCloseTo(6 - Math.PI * 2, 9);
    expect(turnBetween(0, 20 * Math.PI + 0.5)).toBeCloseTo(0.5, 9);
  });
});

describe('a mech’s footwork', () => {
  it('faces its legs the way it walks and its torso the way it aims', () => {
    const feet = new Footwork();
    const motion = walkFor(feet, 20, 0, Math.PI / 4);
    expect(feet.yaw).toBeCloseTo(Math.PI / 2, 3);
    expect(motion.twist).toBeCloseTo(-Math.PI / 4, 3);
    expect(motion.walk.direction).toBeCloseTo(0, 3);
  });

  it('walks backward from what it aims at, rather than turning its back', () => {
    const feet = new Footwork();
    const motion = walkFor(feet, 0, -20, 0);
    expect(feet.yaw).toBeCloseTo(0, 3);
    expect(Math.abs(motion.walk.direction)).toBeCloseTo(Math.PI, 3);
    expect(motion.twist).toBeCloseTo(0, 3);
  });

  it('never twists its torso further than its waist turns', () => {
    const feet = new Footwork();
    const motion = createMotion();
    for (let i = 0; i < 240; i++) {
      const aim = i * 0.2;
      feet.step(motion, 0.4, 0, aim, DT, longest, settings);
      expect(Math.abs(motion.twist)).toBeLessThanOrEqual(1.5 + 1e-9);
    }
  });

  it('keeps a planted foot still while its legs can reach', () => {
    const feet = new Footwork();
    const motion = walkFor(feet, 0, 20, 0);
    const before = motion.walk.phase;
    feet.step(motion, 0, 20 * DT, 0, DT, longest, settings);
    // One cycle covers one stride of ground.
    const cycles = turnBetween(before, motion.walk.phase) / (Math.PI * 2);
    expect(cycles * motion.walk.stride).toBeCloseTo(20 * DT, 3);
  });

  it('never runs its legs faster than a little over the cadence', () => {
    const feet = new Footwork();
    const motion = walkFor(feet, 0, 90, 0);
    const before = motion.walk.phase;
    feet.step(motion, 0, 90 * DT, 0, DT, longest, settings);
    const cycles = turnBetween(before, motion.walk.phase) / (Math.PI * 2);
    expect(cycles / DT).toBeLessThanOrEqual(settings.cadence * 1.35 + 1e-6);
  });

  it('stands still when it stops, with its legs coming round to a far aim', () => {
    const feet = new Footwork();
    walkFor(feet, 20, 0, Math.PI / 2);
    const motion = walkFor(feet, 0, 0, -Math.PI / 2);
    expect(motion.walk.stride).toBe(0);
    // They stop once the torso is comfortable, and no sooner.
    expect(Math.abs(motion.twist)).toBeLessThanOrEqual(0.75);
  });

  it('tips into its movement, whichever way its legs face', () => {
    const ahead = walkFor(new Footwork(), 0, 40, 0);
    expect(ahead.leanForward).toBeCloseTo(settings.lean, 3);
    expect(ahead.leanSide).toBeCloseTo(0, 3);
    const back = walkFor(new Footwork(), 0, -40, 0);
    expect(back.leanForward).toBeCloseTo(-settings.lean, 3);
  });

  it('takes no steps on legs that fly, which still follow the way it goes', () => {
    const feet = new Footwork();
    const motion = walkFor(feet, 40, 0, 0.5, { ...settings, flies: true });
    expect(feet.yaw).toBeCloseTo(Math.PI / 2, 3);
    expect(motion.twist).toBeCloseTo(0.5 - Math.PI / 2, 3);
    expect(motion.walk.stride).toBe(0);
    // What tips it is its flight, which is tested in stage-flight.test.ts.
    expect([motion.leanForward, motion.leanSide]).toEqual([0, 0]);
  });

  it('faces a new mech’s aim at once, also while time stands still', () => {
    const feet = new Footwork();
    const stand = (aim: number) => {
      const motion = createMotion();
      feet.step(motion, 0, 0, aim, 0, longest, settings);
      return motion;
    };
    const { yaw } = feet;
    expect(stand(yaw + 0.5)).toMatchObject({ twist: 0.5 });
    // A torso turns only so far on its legs, and those wait until time goes on.
    expect(Math.abs(stand(yaw + 3).twist)).toBeLessThan(2);
    expect(feet.yaw).toBe(yaw);
  });
});
