import { describe, expect, it } from 'vitest';
import { removeBullet } from '../../src/sim/bullets';
import { step, type World } from '../../src/sim/world';
import { fitted, hold, rest, right } from './shootingRange';

/** What the upgrades in src/data/upgrades/guns.json do, each as its line says. */

/** A quiet room without cover, and a mech with just this arm. */
function range(leftArm: string): World {
  const world = fitted({ leftArm, rightArm: null });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

/** Holds the trigger for `steps`, with the heat taken away, and counts the shots. */
function cold(world: World, steps: number): number {
  const before = world.tally.shots;
  for (let i = 0; i < steps; i++) {
    world.player.weapon.heat.value = 0;
    hold(world, 1);
  }
  return world.tally.shots - before;
}

describe('the autocannon’s flak belt', () => {
  it('makes every sixth shot a shell that bursts into eight where you point', () => {
    const world = range('autocannon^flakbelt');
    const { playerBullets: rounds, tally, player } = world;
    /** Where the bullets of this size are. The shell is wider than a round, and its pieces are as wide as one. */
    const wide = (radius: number): number[] =>
      [...rounds.x.slice(0, rounds.count)].filter((_, i) => rounds.radius[i] === radius);
    while (tally.shots < 5) hold(world, 1);
    expect(wide(5)).toHaveLength(0);
    while (tally.shots < 6) hold(world, 1);
    expect(wide(5)).toHaveLength(1);
    // The rounds are out of the way, so that what is left is the shell and what it becomes.
    let far = 0;
    for (let i = rounds.count - 1; i >= 0; i--) if (rounds.radius[i] === 3) removeBullet(rounds, i);
    for (let i = 0; i < 60 && wide(5).length > 0; i++) {
      far = Math.max(far, ...wide(5));
      step(world, right(world, false));
    }
    // `right` points 200 px away.
    expect(wide(3)).toHaveLength(8);
    expect(Math.abs(far - player.x - 200)).toBeLessThan(12);
  });
});

describe('the autocannon’s walking fire', () => {
  it('fires twice as fast in the end', () => {
    const plain = range('autocannon');
    const world = range('autocannon^walkingfire');
    expect(cold(world, 60) / cold(plain, 60)).toBeLessThan(1.5);
    cold(world, 90);
    expect(cold(world, 240) / cold(plain, 240)).toBeCloseTo(2, 1);
  });

  it('slows your walk as it climbs, until you let go', () => {
    const world = range('autocannon^walkingfire');
    const walk = (fire: boolean): number => {
      const { x } = world.player;
      world.player.weapon.heat.value = 0;
      step(world, right(world, fire, { moveX: -1 }));
      return x - world.player.x;
    };
    let steps = 0;
    while (steps++ < 20) walk(false);
    const free = walk(false);
    for (steps = 0; steps < 150; steps++) walk(true);
    expect(walk(true) / free).toBeCloseTo(0.55, 2);
    rest(world, 60);
    for (steps = 0; steps < 20; steps++) walk(false);
    expect(walk(false)).toBeCloseTo(free, 5);
  });
});
