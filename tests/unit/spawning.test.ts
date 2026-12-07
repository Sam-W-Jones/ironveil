import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { bodyFits } from '../../src/sim/body';
import { isActive } from '../../src/sim/enemies';
import { MAX_ENEMIES } from '../../src/sim/limits';
import { NO_INPUT } from '../../src/sim/player';
import { createWorld, resetRoom, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

// respawnMs, 1500 ms, in steps.
const WAIT = 90;

/** Steps a world with the player standing still and unhittable, so the room never resets. */
function run(world: World, steps: number): World {
  world.invulnerable = true;
  for (let i = 0; i < steps; i++) step(world, NO_INPUT);
  return world;
}

const count = (world: World): number => world.enemies.length;

describe("the room's enemies", () => {
  it('arrive together respawnMs after the room starts', () => {
    const world = run(makeWorld(3), WAIT);
    expect(count(world)).toBe(0);
    run(world, 1);
    expect(count(world)).toBe(3);
    for (const enemy of world.enemies) expect(isActive(enemy, world.tuning.enemies)).toBe(false);
  });

  it('appear away from you, on the floor, clear of cover and of each other, facing you', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const world = run(makeWorld(seed), WAIT + 1);
      const { player, enemies } = world;
      for (const [k, enemy] of enemies.entries()) {
        const r = enemy.def.radius;
        expect(Math.hypot(enemy.x - player.x, enemy.y - player.y)).toBeGreaterThanOrEqual(400);
        expect(bodyFits(enemy, r, world.arena)).toBe(true);
        expect(enemy.facing).toBeCloseTo(Math.atan2(player.y - enemy.y, player.x - enemy.x), 9);
        for (const other of enemies.slice(k + 1)) {
          expect(Math.hypot(other.x - enemy.x, other.y - enemy.y)).toBeGreaterThanOrEqual(2 * r);
        }
      }
    }
  });

  it('place the same way for the same seed, and differently for another', () => {
    const spots = (seed: number) =>
      run(makeWorld(seed), WAIT + 1).enemies.map((enemy) => [enemy.x, enemy.y]);
    expect(spots(5)).toEqual(spots(5));
    expect(spots(5)).not.toEqual(spots(6));
  });

  it('replace one that dies respawnMs later, keeping the rest', () => {
    const world = run(makeWorld(3), WAIT + 1);
    const [dead, ...rest] = world.enemies;
    dead!.harm = dead!.def.health;
    run(world, 1);
    expect(world.enemies).toEqual(rest);
    run(world, WAIT - 1);
    expect(count(world)).toBe(2);
    run(world, 1);
    expect(count(world)).toBe(3);
  });

  it('follow the count: more arrive respawnMs later, and fewer removes none', () => {
    const world = run(makeWorld(3), WAIT + 1);
    world.tuning.enemies.count = 5;
    run(world, WAIT);
    expect(count(world)).toBe(3);
    run(world, 1);
    expect(count(world)).toBe(5);

    world.tuning.enemies.count = 1;
    run(world, 200);
    expect(count(world)).toBe(5);
    // Those that die are not replaced until only the count is left.
    for (const enemy of world.enemies.slice(0, 2)) enemy.harm = enemy.def.health;
    run(world, 200);
    expect(count(world)).toBe(3);
  });

  it('come back respawnMs after the room resets', () => {
    const world = run(makeWorld(3), WAIT + 1);
    resetRoom(world);
    expect(count(world)).toBe(0);
    expect(world.spawner.waits).toEqual([]);
    run(world, WAIT);
    expect(count(world)).toBe(0);
    run(world, 1);
    expect(count(world)).toBe(3);
  });

  it('are kept nowhere in stress mode', () => {
    const world = createWorld({
      seed: 3,
      tuning: structuredClone(tuning),
      content: loadBuiltInContent(),
      stress: 100,
    });
    run(world, 200);
    expect(count(world)).toBe(0);
  });
});

describe("the debug panel's spawn button", () => {
  it('adds enemies at once, above the count, and they are not replaced', () => {
    const world = run(makeWorld(3), WAIT + 1);
    world.spawner.requests = 2;
    run(world, 1);
    expect(count(world)).toBe(5);
    expect(world.spawner.requests).toBe(0);
    for (const enemy of world.enemies.slice(3)) enemy.harm = enemy.def.health;
    run(world, 200);
    expect(count(world)).toBe(3);
  });

  it('works in stress mode too', () => {
    const world = createWorld({
      seed: 3,
      tuning: structuredClone(tuning),
      content: loadBuiltInContent(),
      stress: 100,
    });
    world.spawner.requests = 2;
    run(world, 1);
    expect(count(world)).toBe(2);
  });

  it(`stops at ${MAX_ENEMIES} enemies`, () => {
    const world = makeWorld(3, 0);
    world.spawner.requests = MAX_ENEMIES + 5;
    run(world, 1);
    expect(count(world)).toBe(MAX_ENEMIES);
    expect(world.spawner.requests).toBe(0);
  });

  it('still finds a spot when none is far enough away, taking one that fits', () => {
    const world = makeWorld(3, 0);
    world.tuning.enemies.spawnDistance = 5000;
    world.spawner.requests = 3;
    run(world, 1);
    expect(count(world)).toBe(3);
    for (const enemy of world.enemies) {
      expect(bodyFits(enemy, enemy.def.radius, world.arena)).toBe(true);
    }
  });
});
