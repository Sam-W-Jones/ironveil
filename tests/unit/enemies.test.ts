import { describe, expect, it } from 'vitest';
import { pipsLeft } from '../../src/sim/armour';
import { createEnemy, isActive, type Enemy } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import { statsOf, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/**
 * A quiet room with one Husk put in by hand at (x, y), ready to act at once
 * unless `warmupMs` says otherwise. The player stands at the room's start,
 * (640, 580), and cannot be hit unless a test says so, so the room never
 * resets mid-test.
 */
function withHusk(x: number, y: number, warmupMs = 0): { world: World; husk: Enemy } {
  const world = makeWorld(1, 0);
  world.tuning.enemies.warmupMs = warmupMs;
  world.invulnerable = true;
  const husk = createEnemy(0, world.content.enemies.get('husk')!, { x, y }, 0, world.rng);
  world.enemies.push(husk);
  return { world, husk };
}

function run(world: World, steps: number, input: PlayerInput = NO_INPUT): void {
  for (let i = 0; i < steps; i++) step(world, input);
}

/** Enemy bullets fired in the last step: only those have not moved yet. */
function newBullets(world: World): { x: number; y: number }[] {
  const b = world.enemyBullets;
  const fresh = [];
  for (let i = 0; i < b.count; i++) {
    if (b.x[i] === b.prevX[i] && b.y[i] === b.prevY[i]) fresh.push({ x: b.x[i], y: b.y[i] });
  }
  return fresh;
}

describe('a Husk', () => {
  it('does nothing while it warms up, then acts at once', () => {
    const { world, husk } = withHusk(140, 580, 600);
    // Its first pattern is due as soon as it is active.
    husk.idle = 96;
    run(world, 35);
    expect(isActive(husk, world.tuning.enemies)).toBe(false);
    expect([husk.x, husk.y, world.enemyBullets.count]).toEqual([140, 580, 0]);
    run(world, 1);
    expect(isActive(husk, world.tuning.enemies)).toBe(true);
    expect(husk.x).toBeCloseTo(140 + 90 / 60, 9);
    expect(world.enemyBullets.count).toBe(1);
  });

  it('walks straight at you at its speed and stops at its range', () => {
    const { world, husk } = withHusk(140, 580);
    run(world, 1);
    expect(husk.x).toBeCloseTo(140 + 90 / 60, 9);
    expect(husk.y).toBe(580);
    run(world, 300);
    expect(husk.x).toBeCloseTo(640 - 240, 9);
    expect(husk.y).toBe(580);
  });

  it('holds still inside its range, facing you', () => {
    const { world, husk } = withHusk(540, 480);
    run(world, 60);
    expect([husk.x, husk.y]).toEqual([540, 480]);
    expect(husk.facing).toBeCloseTo(Math.PI / 4, 9);
  });

  it('fires its patterns in turn, each followed by its cooldown', () => {
    // At its range, so it stays put.
    const { world, husk } = withHusk(400, 580);
    // The ring's 1600 ms cooldown has just begun, so the burst comes in step 96.
    husk.idle = 0;
    const fired: [number, number][] = [];
    for (let n = 1; n <= 300; n++) {
      step(world, NO_INPUT);
      const fresh = newBullets(world);
      if (fresh.length > 0) fired.push([n, fresh.length]);
      if (n === 96) {
        // Aimed at you, from its edge.
        expect(fresh[0]!.x).toBeCloseTo(414, 9);
        expect(fresh[0]!.y).toBeCloseTo(580, 9);
      }
      if (n === 180) {
        // A ring of 12 around its edge, 30° apart.
        const angles = fresh.map((b) =>
          Math.round((Math.atan2(b.y - 580, b.x - 400) * 6) / Math.PI),
        );
        expect(new Set(angles).size).toBe(12);
        for (const b of fresh) expect(Math.hypot(b.x - 400, b.y - 580)).toBeCloseTo(14, 9);
      }
    }
    // A burst every 100 ms, then 1200 ms, the ring, then 1600 ms.
    expect(fired).toEqual([
      [96, 1],
      [102, 1],
      [108, 1],
      [180, 12],
      [276, 1],
      [282, 1],
      [288, 1],
    ]);
  });

  it('starts firing a random part of a cooldown after it warms up', () => {
    const def = makeWorld(1, 0).content.enemies.get('husk')!;
    const idles = Array.from(
      { length: 40 },
      (_, seed) => createEnemy(0, def, { x: 0, y: 0 }, 0, new Rng(seed)).idle,
    );
    for (const idle of idles) {
      expect(Number.isInteger(idle)).toBe(true);
      expect(idle).toBeGreaterThanOrEqual(0);
      expect(idle).toBeLessThanOrEqual(96);
    }
    expect(new Set(idles).size).toBeGreaterThan(10);
  });
});

describe('your bullets against a Husk', () => {
  const fireAt = (x: number, y: number): PlayerInput => ({
    ...NO_INPUT,
    aimAt: { x, y },
    fire: true,
  });

  it('take its health one hit at a time until it dies and is gone', () => {
    const { world, husk } = withHusk(400, 580);
    const harms = [0];
    let passed = false;
    for (let i = 0; i < 300 && world.enemies.length > 0; i++) {
      step(world, fireAt(400, 580));
      if (husk.harm !== harms[harms.length - 1]) harms.push(husk.harm);
      // No shot gets past it while it lives.
      const b = world.playerBullets;
      for (let k = 0; k < b.count; k++) passed ||= b.x[k] < 400 - 14;
    }
    expect(world.enemies).toEqual([]);
    expect(harms).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(passed).toBe(false);
    // Once it is gone, shots fly on.
    run(world, 30, fireAt(400, 580));
    const b = world.playerBullets;
    expect(Array.from(b.x.subarray(0, b.count)).some((x) => x < 400 - 14)).toBe(true);
  });

  it('mark the step of each hit, for its flash', () => {
    const { world, husk } = withHusk(400, 580);
    expect(husk.sinceHit).toBeNull();
    let i = 0;
    for (; i < 60 && husk.harm === 0; i++) step(world, fireAt(400, 580));
    expect(husk.harm).toBe(1);
    expect(husk.sinceHit).toBe(0);
    // Shots come 7 and 8 steps apart, so the next hit is at least 7 steps later.
    run(world, 6);
    expect(husk.sinceHit).toBe(6);
    for (i = 0; i < 60 && husk.harm === 1; i++) step(world, fireAt(400, 580));
    expect(husk.harm).toBe(2);
    expect(husk.sinceHit).toBe(0);
  });

  it('pass through it while it warms up', () => {
    const { world, husk } = withHusk(400, 580, 3000);
    run(world, 60, fireAt(400, 580));
    expect(husk.harm).toBe(0);
    const b = world.playerBullets;
    expect(Array.from(b.x.subarray(0, b.count)).some((x) => x < 400 - 14)).toBe(true);
  });
});

describe('touching a Husk', () => {
  it('costs a pip when its body meets your cockpit', () => {
    const { world, husk } = withHusk(540, 580);
    world.invulnerable = false;
    husk.def.move = { kind: 'chase', range: 0 };
    // It never fires in this test.
    husk.idle = -1e6;
    let steps = 0;
    while (pipsLeft(world.player.armour, statsOf(world).armour) === 3 && steps < 200) {
      step(world, NO_INPUT);
      steps += 1;
    }
    // From 100 px apart at 1.5 px a step, they first come closer than
    // touching, 14 + 4 px, in step 55.
    expect(steps).toBe(55);
    expect(pipsLeft(world.player.armour, statsOf(world).armour)).toBe(3 - husk.def.contactDamage);
  });

  it('does nothing while it warms up, or while you cannot be hit', () => {
    // 10 px away: touching from the start.
    const { world, husk } = withHusk(630, 580, 600);
    world.invulnerable = false;
    husk.idle = -1e6;
    run(world, 35);
    expect(pipsLeft(world.player.armour, statsOf(world).armour)).toBe(3);
    run(world, 1);
    expect(pipsLeft(world.player.armour, statsOf(world).armour)).toBe(2);

    const guarded = withHusk(630, 580);
    guarded.husk.idle = -1e6;
    run(guarded.world, 120);
    expect(pipsLeft(guarded.world.player.armour, statsOf(guarded.world).armour)).toBe(3);
  });
});

describe('two Husks', () => {
  it('never stack: they are pushed apart until they only touch', () => {
    const { world, husk } = withHusk(400, 580);
    const other = createEnemy(1, husk.def, { x: 400, y: 580 }, 0, world.rng);
    world.enemies.push(other);
    for (let i = 0; i < 120; i++) {
      step(world, NO_INPUT);
      expect(Math.hypot(other.x - husk.x, other.y - husk.y)).toBeGreaterThan(28 - 1e-6);
    }
  });
});
