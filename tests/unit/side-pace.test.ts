import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { NO_INPUT } from '../../src/sim/player';
import { step, type World } from '../../src/sim/world';
import { openRoom, put } from './foes';
import { fitOdd, strip } from './oddParts';

/** A core that lets the enemies' side of the room go at its full pace only while you move. */

function holding(share: number, easeMs = 0): World {
  const world = openRoom({ you: { x: 300, y: 450 } });
  strip(world);
  fitOdd(world, 'core', 'fission-core', { held: { share, easeMs } });
  return world;
}

const stand = (world: World, steps: number) => {
  for (let k = 0; k < steps; k++) step(world, NO_INPUT);
};
const walk = (world: World, steps: number) => {
  for (let k = 0; k < steps; k++) step(world, { ...NO_INPUT, moveX: k % 60 < 30 ? 1 : -1 });
};

describe('the pace of the enemies’ side', () => {
  it('is a share of itself while you stand: they move, wait and fire that much slower', () => {
    const [held, plain] = [holding(0.25), openRoom({ you: { x: 300, y: 450 } })];
    strip(plain);
    const [slow, quick] = [held, plain].map((world) => {
      const husk = put(world, 'husk', { x: 900, y: 450 });
      const from = { x: husk.x, age: husk.age };
      stand(world, 80);
      return { gone: from.x - husk.x, aged: husk.age - from.age };
    });
    expect([slow!.aged, quick!.aged]).toEqual([20, 80]);
    expect(slow!.gone / quick!.gone).toBeCloseTo(0.25, 6);
  });

  it('is whole while you walk, and slows their bullets and shells with them', () => {
    const world = holding(0.25);
    const husk = put(world, 'husk', { x: 900, y: 450 }, { idle: -1e6 });
    const age = husk.age;
    walk(world, 40);
    expect(husk.age - age).toBe(40);
    spawnBullet(world.enemyBullets, 900, 200, Math.PI, 600, 5);
    stand(world, 9);
    expect(900 - world.enemyBullets.x[0]!).toBeCloseTo(10 * 9 * 0.25, 6);
  });

  it('eases from the one to the other, and may stop them dead', () => {
    const world = holding(0, 500);
    const husk = put(world, 'husk', { x: 900, y: 450 });
    stand(world, 30);
    expect(world.player.side.now).toBeCloseTo(0, 9);
    const { x, age } = husk;
    stand(world, 120);
    expect([husk.x, husk.age]).toEqual([x, age]);
    walk(world, 15);
    expect(world.player.side.now).toBeCloseTo(0.5, 6);
  });

  it('leaves your own shots, and what they do to an enemy, at their full pace', () => {
    const world = holding(0);
    const husk = put(world, 'husk', { x: 900, y: 450 });
    husk.age = 10_000;
    stand(world, 5);
    spawnBullet(world.playerBullets, 800, 450, 0, 600, 4);
    stand(world, 12);
    expect(husk.harm).toBe(1);
    expect(husk.sinceHit).toBeGreaterThan(2);
  });

  it('is nothing to a core without it, or one that is offline', () => {
    const world = holding(0);
    world.player.armour.offline.core = true;
    const husk = put(world, 'husk', { x: 900, y: 450 });
    const { age } = husk;
    stand(world, 10);
    expect(husk.age - age).toBe(10);
    expect(world.player.side).toEqual({ now: 1, owed: 0 });
  });
});
