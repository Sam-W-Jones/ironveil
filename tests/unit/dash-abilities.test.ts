import { describe, expect, it } from 'vitest';
import { PartDefSchema, type Rect } from '../../src/data/schemas';
import { spawnBullet } from '../../src/sim/bullets';
import { dashesLeft } from '../../src/sim/dash';
import { NO_INPUT } from '../../src/sim/player';
import { MAX_DECOYS } from '../../src/sim/limits';
import { emptyRoom } from '../../src/sim/room';
import { statsOf, step, type World } from '../../src/sim/world';
import { openRoom, put } from './foes';
import { fitDash, strip } from './oddParts';
import { addTarget } from './shootingRange';

/** What a dash may do besides carry you since Phase 12, each alone. The starting legs go 140 px in 11 steps. */

function dasher(dash: Record<string, unknown>, cover: Rect[] = []): World {
  const world = openRoom({ cover, you: { x: 600, y: 450 } });
  strip(world);
  fitDash(world, dash);
  return world;
}

/** Dashes right, and takes the steps it lasts. */
function dashRight(world: World, steps = 11): void {
  step(world, { ...NO_INPUT, moveX: 1, dash: true });
  for (let k = 1; k < steps; k++) step(world, NO_INPUT);
}

describe('a dash that lands', () => {
  const land = { radius: 90, damage: 5, shove: 60 };

  it('clears the bullets and hurts and throws back the enemies where it ends', () => {
    const world = dasher({ land });
    const near = addTarget(world, 190, 50);
    const far = addTarget(world, 400, 50);
    const x = near.x;
    dashRight(world, 10);
    spawnBullet(world.enemyBullets, world.player.x + 20, 460, 0, 0, 5);
    spawnBullet(world.enemyBullets, 200, 200, 0, 0, 5);
    expect([near.harm, world.enemyBullets.count, world.tally.dashLandings]).toEqual([0, 2, 0]);
    dashRight(world, 0);
    step(world, NO_INPUT);
    expect([near.harm, far.harm, world.enemyBullets.count]).toEqual([5, 0, 1]);
    expect(world.tally.dashLandings).toBe(1);
    for (let k = 0; k < 40; k++) step(world, NO_INPUT);
    expect(near.x - x).toBeCloseTo(60, 0);
    // Only the once.
    expect(near.harm).toBe(5);
  });

  it('does not move a boss, nor what never leaves its place, but hurts both', () => {
    const world = dasher({ land });
    const boss = put(world, 'gatekeeper', { x: 780, y: 450 });
    boss.age = 10_000;
    const { x, y } = boss;
    dashRight(world, 12);
    expect(boss.harm).toBeGreaterThan(0);
    expect(boss.shove).toEqual({ x: 0, y: 0 });
    // It may still walk.
    expect(Math.hypot(boss.x - x, boss.y - y)).toBeLessThan(30);
  });
});

describe('a dash that rams', () => {
  const ram = { damage: 7, charges: 1 };

  it('hurts each enemy it goes through once, and gives its charge back for the first', () => {
    const world = dasher({ ram });
    const [one, two, off] = [
      addTarget(world, 60, 50),
      addTarget(world, 110, 50),
      addTarget(world, 60, 50, 90),
    ];
    dashRight(world);
    expect([one.harm, two.harm, off.harm]).toEqual([7, 7, 0]);
    expect(dashesLeft(world.player.dash, statsOf(world).dash)).toBe(1);
    const miss = dasher({ ram });
    dashRight(miss);
    expect(dashesLeft(miss.player.dash, statsOf(miss).dash)).toBe(0);
  });

  it('is not hurt by the touch of what it strikes, though its cover has run out', () => {
    for (const rams of [true, false]) {
      const world = dasher({ invulnMs: 0, ...(rams && { ram }) });
      world.invulnerable = false;
      const husk = addTarget(world, 80, 50);
      Object.assign(husk, { def: { ...husk.def, contactDamage: 1 } });
      dashRight(world, 9);
      expect(world.tally.playerHits).toBe(rams ? 0 : 1);
    }
  });

  it('breaks the crates in its way only if it says so', () => {
    for (const breaks of [true, false]) {
      const world = dasher({ ram: { ...ram, breaks } });
      const crate = { x: 660, y: 420, w: 40, h: 60 };
      Object.assign(world.room, { crates: [crate] });
      emptyRoom(world);
      world.arena = { ...world.arena, cover: [crate], crates: [crate] };
      world.crates = [{ index: 0, rect: crate, damage: 0, sinceHit: null, sinceBroken: null }];
      dashRight(world);
      expect(world.arena.crates).toHaveLength(breaks ? 0 : 1);
      if (breaks) expect(world.player.x).toBeCloseTo(740, -1);
      else expect(world.player.x).toBeLessThan(660);
    }
  });
});

describe('a dash that leaves fire', () => {
  const fire = { what: 'fire', radius: 24, ms: 2000, damage: 3, everyMs: 500 };

  it('burns what stands in it, so often, and once however many patches meet there', () => {
    const world = dasher({ leaves: fire });
    dashRight(world);
    expect(world.fires.length).toBeGreaterThan(4);
    const inside = addTarget(world, 0, 100);
    inside.x = 670;
    const flier = addTarget(world, 0, 100);
    Object.assign(flier, { x: 670, def: { ...flier.def, flies: true } });
    const start = world.tick;
    while (world.fires.length > 0) step(world, NO_INPUT);
    // Two seconds of it, counting the step the last patch was lit in.
    expect(world.tick - start).toBe(119);
    expect(inside.harm).toBe(3 * 4);
    expect(flier.harm).toBe(0);
    expect(world.tally.enemyHits).toBe(4);
  });

  it('is gone with the room, and never hurts you', () => {
    const world = dasher({ leaves: fire });
    world.invulnerable = false;
    dashRight(world);
    for (let k = 0; k < 40; k++) step(world, { ...NO_INPUT, moveX: -1 });
    expect(world.tally.playerHits).toBe(0);
    expect(world.fires.length).toBeGreaterThan(0);
    emptyRoom(world);
    expect(world.fires).toHaveLength(0);
  });
});

describe('a dash that leaves a decoy', () => {
  const decoy = { what: 'decoy', ms: 1000 };

  it('stands where the dash began, and enemies turn to it until it is gone', () => {
    const world = dasher({ leaves: decoy });
    const husk = put(world, 'husk', { x: 600, y: 200 });
    dashRight(world);
    expect(world.decoys).toMatchObject([{ x: 600, y: 450 }]);
    expect(world.player.x).toBeGreaterThan(700);
    expect([husk.aimX, husk.aimY]).toEqual([600, 450]);
    for (let k = 0; k < 60; k++) step(world, NO_INPUT);
    expect(world.decoys).toHaveLength(0);
    expect(husk.aimX).toBe(world.player.x);
  });

  it('draws the bullets that turn too, and keeps arrivals away from you, not from it', () => {
    const world = dasher({ leaves: { ...decoy, ms: 60_000 } });
    dashRight(world);
    world.player.x = 1000;
    spawnBullet(world.enemyBullets, 600, 200, 0, 60, 5, {
      ...{ damage: 1, range: Infinity, pierce: 0, homing: 0.1 },
    });
    for (let k = 0; k < 30; k++) step(world, NO_INPUT);
    expect(Math.atan2(world.enemyBullets.vy[0]!, world.enemyBullets.vx[0]!)).toBeCloseTo(
      Math.PI / 2,
      0,
    );
    for (let k = 0; k < 12; k++) {
      world.enemies.length = 0;
      world.spawner.requests = 1;
      step(world, NO_INPUT);
      const [enemy] = world.enemies;
      const away = Math.hypot(enemy!.x - world.player.x, enemy!.y - world.player.y);
      expect(away).toBeGreaterThanOrEqual(world.tuning.enemies.spawnDistance);
    }
  });

  it('never stands with more than a few others', () => {
    const world = dasher({ leaves: { ...decoy, ms: 60_000 }, cooldownMs: 0 });
    for (let k = 0; k < 200; k++)
      step(world, { ...NO_INPUT, dash: true, moveX: k % 40 < 20 ? 1 : -1 });
    expect(world.decoys).toHaveLength(MAX_DECOYS);
  });
});

describe('a dash that springs', () => {
  const wall = { x: 660, y: 300, w: 40, h: 300 };

  it('goes back off what it runs into, a whole dash of it, for nothing', () => {
    const world = dasher({ springs: 1 }, [wall]);
    dashRight(world, 4);
    expect(world.player.dash).toMatchObject({ dirX: -1, sprung: 1, spent: 0 });
    for (let k = 0; k < 12; k++) step(world, NO_INPUT);
    expect(world.player.x).toBeLessThan(660 - 14 - 110);
    expect(dashesLeft(world.player.dash, statsOf(world).dash)).toBe(1);
    // It counts as a dash of its own.
    expect(world.tally.dashes).toBe(2);
  });

  it('leaves at the angle it came in at', () => {
    const world = dasher({ springs: 1 }, [wall]);
    step(world, { ...NO_INPUT, moveX: 1, moveY: 1, dash: true });
    for (let k = 0; k < 6; k++) step(world, NO_INPUT);
    expect(world.player.dash.dirX).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(world.player.dash.dirY).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('slides along what it only brushes, and stops at its last spring', () => {
    const world = dasher({ springs: 1 }, [wall]);
    step(world, { ...NO_INPUT, moveX: 0.2, moveY: 1, dash: true });
    world.player.x = 640;
    for (let k = 0; k < 6; k++) step(world, NO_INPUT);
    expect(world.player.dash.sprung).toBe(0);
    // Between two walls, it goes to one and back to the other, and no more.
    const lane = dasher({ springs: 1 }, [wall, { x: 520, y: 300, w: 40, h: 300 }]);
    dashRight(lane, 40);
    expect(lane.player.dash.sprung).toBe(1);
    expect(lane.tally.dashes).toBe(2);
    expect(lane.player.x).toBeCloseTo(560 + 14, 0);
  });
});

it('does none of it on offline legs', () => {
  const all = {
    land: { radius: 90, damage: 5, shove: 60 },
    ram: { damage: 7 },
    leaves: { what: 'decoy', ms: 500 },
    springs: 2,
  };
  const world = dasher(all, [{ x: 720, y: 300, w: 40, h: 300 }]);
  world.player.armour.offline.legs = true;
  const target = addTarget(world, 60, 50);
  dashRight(world, 14);
  expect([target.harm, world.decoys.length, world.tally.dashLandings]).toEqual([0, 0, 0]);
  expect(world.player.dash.sprung).toBe(0);
});

it('refuses legs that slip through cover and spring off it', () => {
  const world = dasher({});
  const slip = world.content.parts.get('slip-legs')!;
  if (slip.slot !== 'legs') throw new Error('not legs');
  const dash = { ...slip.dash, springs: 1 };
  expect(() => PartDefSchema.parse({ ...slip, dash })).toThrow(/nothing to spring off/);
});
