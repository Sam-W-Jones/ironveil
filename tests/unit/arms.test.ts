import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { armMount, armMuzzle } from '../../src/sim/arms';
import type { Player } from '../../src/sim/player';
import type { GunSettings } from '../../src/sim/weapon';
import { spawn } from './playerRoom';

const arms = {
  ...{ spread: 10, headAhead: 4, backBehind: 6, convergeMin: 48 },
  ...{ pressMs: 0, pressShare: 0, beamTurnDeg: 0 },
};
const gun: GunSettings = {
  patternId: 'autocannon',
  fireRate: 8,
  heatPerShot: 4,
  barrelLength: 24,
  single: false,
};
const facing = (aim: number): Player => ({ ...spawn({ x: 100, y: 100 }), aim });

describe('the arm mounts', () => {
  it('sit either side of the centre, square to the aim', () => {
    // Aiming right, left is up the screen; aiming down, left is to the right.
    const right = facing(0);
    expect(armMount(right, 'leftArm', arms)).toEqual({ x: 100, y: 90 });
    expect(armMount(right, 'rightArm', arms)).toEqual({ x: 100, y: 110 });
    const down = facing(Math.PI / 2);
    expect(armMount(down, 'leftArm', arms).x).toBeCloseTo(110, 12);
    expect(armMount(down, 'rightArm', arms).x).toBeCloseTo(90, 12);
    expect(armMount(down, 'leftArm', arms).y).toBeCloseTo(100, 12);
  });

  it('meet at the centre with no spread', () => {
    expect(armMount(facing(1), 'leftArm', { ...arms, spread: 0 })).toEqual({ x: 100, y: 100 });
  });
});

describe('an arm muzzle', () => {
  it("starts at the arm's mount, reaches out by its barrel, and aims at the aim point", () => {
    const muzzle = armMuzzle(facing(0), 'rightArm', { x: 300, y: 100 }, gun, arms);
    expect(muzzle).toMatchObject({ x: 100, y: 110, reach: 24, target: { x: 300, y: 100 } });
    expect(muzzle.facing).toBeCloseTo(Math.atan2(-10, 200), 12);
  });

  it('fires straight along the aim when the aim point is too close, or missing', () => {
    const player = facing(0);
    // 47 px from the centre: closer than convergeMin.
    expect(armMuzzle(player, 'leftArm', { x: 147, y: 100 }, gun, arms).facing).toBe(0);
    expect(armMuzzle(player, 'leftArm', { x: 148, y: 100 }, gun, arms).facing).toBeCloseTo(
      Math.atan2(10, 48),
      12,
    );
    expect(armMuzzle(player, 'leftArm', null, gun, arms).facing).toBe(0);
  });

  it('starts with the tuning that ships', () => {
    expect(defaultTuning().arms).toMatchObject({ spread: 11, convergeMin: 48 });
  });
});
