import { describe, expect, it } from 'vitest';
import { addPhantom, spawnBullet } from '../../src/sim/bullets';
import { MAX_PLAYER_BULLETS } from '../../src/sim/limits';
import { NO_INPUT } from '../../src/sim/player';
import { step, type World } from '../../src/sim/world';
import { openRoom } from './foes';
import { fitOdd, strip } from './oddParts';
import { addTarget, right } from './shootingRange';

/** Enemy bullets that become yours: one rule, whatever turns them. */

function mech(slot: 'leftArm' | 'back', base: string, turns: boolean): World {
  const world = openRoom({ you: { x: 600, y: 450 } });
  strip(world);
  const plain = world.content.parts.get(base)!;
  const own = 'sweep' in plain && plain.sweep ? { sweep: { ...plain.sweep, turns } } : {};
  const held = 'shield' in plain && plain.shield ? { shield: { ...plain.shield, turns } } : {};
  fitOdd(world, slot, base, slot === 'back' ? { turns } : { ...own, ...held });
  return world;
}

/** An enemy bullet to the right of you, flying left at 120 px/s. */
const incoming = (world: World, x: number, damage = 1) =>
  spawnBullet(world.enemyBullets, x, 450, Math.PI, 120, 6, {
    ...{ damage, range: 500, pierce: 0, homing: 0.1, burst: undefined },
  });

describe('a turned bullet', () => {
  it('goes back the way it came as yours, by a blade', () => {
    const world = mech('leftArm', 'arc-blade', true);
    incoming(world, 640, 2);
    step(world, right(world, true));
    expect([world.enemyBullets.count, world.playerBullets.count]).toEqual([0, 1]);
    expect([world.tally.cuts, world.tally.turned]).toEqual([1, 1]);
    const { vx, vy, damage, radius, range, homing } = world.playerBullets;
    const { turned } = world.tuning;
    const speed = Math.max(turned.minSpeed, 120 * turned.speedScale) / 60;
    expect([vx[0], damage[0], radius[0], range[0], homing[0]]).toEqual([
      expect.closeTo(speed, 9),
      ...[2 * turned.damage, 6, Infinity, 0],
    ]);
    expect(vy[0]).toBeCloseTo(0, 9);
    const target = addTarget(world, 200, 100);
    for (let k = 0; k < 60; k++) step(world, NO_INPUT);
    expect(target.harm).toBe(2 * turned.damage);
  });

  it('does so by a shield, for the same heat', () => {
    const heats = [true, false].map((turns) => {
      const world = mech('leftArm', 'bulwark-shield', turns);
      incoming(world, 650);
      for (let k = 0; k < 40; k++) step(world, right(world, true));
      expect([world.tally.blocks, world.tally.turned]).toEqual([1, turns ? 1 : 0]);
      expect(world.playerBullets.count).toBe(turns ? 1 : 0);
      return world.player.weapon.heat.value;
    });
    expect(heats[0]).toBe(heats[1]);
  });

  it('flies outward from a pulse, one that lay still too', () => {
    const world = mech('back', 'pulse', true);
    spawnBullet(world.enemyBullets, 600, 500, 0, 0, 5);
    spawnBullet(world.enemyBullets, 560, 450, 0, 60, 5);
    step(world, { ...NO_INPUT, ability: true });
    const { count, vx, vy } = world.playerBullets;
    expect([count, world.enemyBullets.count]).toEqual([2, 0]);
    const ways = [0, 1].map((i) => [Math.sign(Math.round(vx[i]!)), Math.sign(Math.round(vy[i]!))]);
    expect(ways).toContainEqual([0, 1]);
    expect(ways).toContainEqual([-1, 0]);
  });

  it('is only gone when it was a phantom, or there is no room for it', () => {
    const world = mech('back', 'pulse', true);
    incoming(world, 640);
    addPhantom(world.enemyBullets, 0, 640, 440, 0, 0);
    step(world, { ...NO_INPUT, ability: true });
    expect([world.enemyBullets.count, world.tally.turned]).toEqual([0, 1]);
    const full = mech('back', 'pulse', true);
    for (let k = 0; k < MAX_PLAYER_BULLETS; k++) {
      spawnBullet(full.playerBullets, 200, 200, 0, 0, 3);
    }
    incoming(full, 640);
    step(full, { ...NO_INPUT, ability: true });
    expect([full.enemyBullets.count, full.tally.turned]).toEqual([0, 0]);
  });

  it('is stopped for good by the same parts when they do not turn', () => {
    const world = mech('back', 'pulse', false);
    incoming(world, 640);
    step(world, { ...NO_INPUT, ability: true });
    expect([world.enemyBullets.count, world.playerBullets.count]).toEqual([0, 0]);
  });
});
