import { describe, expect, it } from 'vitest';
import { isVeilTouched } from '../../src/sim/build';
import { PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { createEnemy } from '../../src/sim/enemies';
import { NO_INPUT } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import { createFloor, dropPart, rollDrop } from '../../src/sim/salvage';
import { resetRoom, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** A quiet room, with nothing on the floor. */
const quiet = (seed = 1): World => makeWorld(seed, 0);

describe('drops', () => {
  it('come from about 30% of kills, picked evenly from every part but the Veil-touched', () => {
    const KILLS = 10_050;
    const world = quiet();
    const floor = createFloor();
    const settings = { ...world.tuning.salvage, maxOnFloor: 10_000 };
    const rng = new Rng(5);
    for (let i = 0; i < KILLS; i++) rollDrop(floor, { x: 0, y: 0 }, world.content, settings, rng);
    expect(floor.items.length / KILLS).toBeGreaterThan(0.27);
    expect(floor.items.length / KILLS).toBeLessThan(0.33);
    const counts = new Map<string, number>();
    for (const item of floor.items) counts.set(item.partId, (counts.get(item.partId) ?? 0) + 1);
    const usual = [...world.content.parts.values()].filter((part) => !isVeilTouched(part));
    // 43 plain, and the 32 parts made from them with modifiers.
    expect(usual).toHaveLength(75);
    expect([...counts.keys()].sort()).toEqual(usual.map(({ id }) => id).sort());
    // About 45 each.
    for (const [id, count] of counts) expect(count, id).toBeGreaterThan(25);
  });

  it('draw once a kill, and once more for the part', () => {
    const world = quiet();
    const draws = (chance: number) => {
      const rng = new Rng(9);
      const settings = { ...world.tuning.salvage, dropChance: chance };
      rollDrop(createFloor(), { x: 0, y: 0 }, world.content, settings, rng);
      return rng;
    };
    /** The generator's next number after `n` draws. */
    const after = (n: number) => {
      const twin = new Rng(9);
      for (let i = 0; i < n; i++) twin.next();
      return twin.next();
    };
    expect(draws(0).next()).toBe(after(1));
    expect(draws(1).next()).toBe(after(2));
  });

  it('land where the Husk died', () => {
    // On open floor, 240 px right of where you start.
    const world = quiet();
    world.tuning.salvage.dropChance = 1;
    world.tuning.enemies.warmupMs = 0;
    const husk = createEnemy(
      0,
      world.content.enemies.get('husk')!,
      { x: 880, y: 580 },
      0,
      world.rng,
    );
    husk.harm = husk.def.health - 1;
    world.enemies.push(husk);
    spawnBullet(world.playerBullets, 880, 580, 0, 0, 30, PLAIN_BULLET);
    step(world, NO_INPUT);
    expect(world.enemies).toEqual([]);
    expect(world.floor.items).toHaveLength(1);
    expect(world.floor.items[0]).toMatchObject({ x: husk.x, y: husk.y, offline: false });
  });

  it('never pile up past maxOnFloor: the oldest goes first', () => {
    const world = quiet();
    const settings = { ...world.tuning.salvage, maxOnFloor: 3 };
    for (let i = 0; i < 5; i++) dropPart(world.floor, 'scanner', { x: i, y: 0 }, false, settings);
    expect(world.floor.items.map((item) => item.id)).toEqual([2, 3, 4]);
  });

  it("come from the panel's button at your feet, and go when the room resets", () => {
    const world = quiet();
    world.floor.requests = 2;
    step(world, NO_INPUT);
    const { x, y } = world.player;
    expect(world.floor.items.map((item) => [item.x, item.y])).toEqual([
      [x, y],
      [x, y],
    ]);
    resetRoom(world);
    expect(world.floor.items).toEqual([]);
  });
});
