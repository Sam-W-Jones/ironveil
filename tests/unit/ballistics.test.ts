import { describe, expect, it } from 'vitest';
import { PatternDefSchema, type PatternDef } from '../../src/data/schemas';
import { pipsLeft } from '../../src/sim/armour';
import {
  createBulletStore,
  endBullet,
  passThrough,
  stepBullets,
  type BulletStore,
} from '../../src/sim/bullets';
import { fireBursts } from '../../src/sim/bursts';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { createEmitter, startPattern, stepEmitter } from '../../src/sim/patterns';
import { NO_INPUT } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import { clearAllBullets } from '../../src/sim/room';
import { statsOf, step, type World } from '../../src/sim/world';
import { degrees, headings, muzzle, pattern, room } from './patternRun';
import { makeWorld } from './worlds';

/** Fires one volley of a pattern from (500, 500), heading right. `others` are the patterns it may burst into. */
function fire(changes: Partial<PatternDef>, others: PatternDef[] = [], arena = room()) {
  const bullets = createBulletStore(256, new Map(others.map((def) => [def.id, def])));
  const emitter = createEmitter();
  startPattern(emitter, pattern(changes));
  stepEmitter(emitter, muzzle(), bullets, arena, new Rng(1));
  return bullets;
}

const heading = (bullets: BulletStore, i = 0) => degrees(Math.atan2(bullets.vy[i], bullets.vx[i]));

describe('homing', () => {
  it('turns a bullet toward its target by so many degrees a second, and no more', () => {
    const bullets = fire({ speed: 60, homing: 90 });
    // The target is straight down: a quarter turn, so a second away.
    const below = [{ x: 500, y: 100_000 }];
    for (let k = 0; k < 20; k++) stepBullets(bullets, room(), below);
    expect(heading(bullets)).toBeCloseTo(30, 6);
    for (let k = 0; k < 60; k++) stepBullets(bullets, room(), below);
    // It has come round, and keeps its speed.
    expect(heading(bullets)).toBeCloseTo(90, 0);
    expect(Math.hypot(bullets.vx[0], bullets.vy[0])).toBeCloseTo(1, 9);
  });

  it('turns the shorter way, and follows the nearest of several', () => {
    const bullets = fire({ speed: 60, homing: 60 });
    stepBullets(bullets, room(), [
      { x: 500, y: 900 },
      { x: 480, y: 460 },
    ]);
    expect(heading(bullets)).toBeCloseTo(-1, 6);
  });

  it('goes on from an enemy it has passed through to the next', () => {
    const bullets = fire({ speed: 60, homing: 60, pierce: 1 });
    const [behind, ahead] = [
      { x: 480, y: 460, id: 1 },
      { x: 500, y: 900, id: 2 },
    ];
    expect(passThrough(bullets, 0, behind.id)).toBe(true);
    stepBullets(bullets, room(), [behind, ahead]);
    expect(heading(bullets)).toBeCloseTo(1, 6);
    // With nothing left that it could hit, it flies on.
    stepBullets(bullets, room(), [behind]);
    expect(heading(bullets)).toBeCloseTo(1, 6);
  });

  it('leaves a bullet alone with no target, or without any homing', () => {
    const lost = fire({ speed: 60, homing: 60 });
    stepBullets(lost, room());
    expect(heading(lost)).toBe(0);
    const plain = fire({ speed: 60 });
    stepBullets(plain, room(), [{ x: 500, y: 900 }]);
    expect(heading(plain)).toBe(0);
  });
});

describe('a life', () => {
  it('ends a bullet after that long, even one that never moves', () => {
    const mine = fire({ speed: 0, lifeMs: 500 });
    for (let k = 0; k < 30; k++) stepBullets(mine, room());
    expect([mine.count, mine.x[0], mine.y[0]]).toEqual([1, 500, 500]);
    stepBullets(mine, room());
    expect(mine.count).toBe(0);
  });
});

describe('a burst', () => {
  const ring = pattern({ id: 'ring', bulletsPerVolley: 4, spreadDeg: 360, speed: 120 });
  const last = pattern({ id: 'last', bulletsPerVolley: 2, spreadDeg: 90, speed: 120 });
  const ends = (bullets: BulletStore, arena = room()) => fireBursts(bullets, [], arena, new Rng(1));

  it('fires where a life ends, the way the bullet was heading', () => {
    const bullets = fire({ speed: 600, lifeMs: 100, burst: 'ring', aim: 'fixed' }, [ring]);
    for (let k = 0; k < 7; k++) stepBullets(bullets, room());
    expect(bullets.count).toBe(0);
    ends(bullets);
    expect(bullets.count).toBe(4);
    expect(Array.from(bullets.x.subarray(0, 4))).toEqual([560, 560, 560, 560]);
    expect(headings(bullets).map(Math.round)).toEqual([0, 90, 180, 270]);
    // Once only.
    ends(bullets);
    expect(bullets.count).toBe(4);
  });

  it('fires where a range ends', () => {
    const bullets = fire({ speed: 600, range: 95, burst: 'ring' }, [ring]);
    for (let k = 0; k < 11; k++) stepBullets(bullets, room());
    ends(bullets);
    expect(bullets.count).toBe(4);
    expect(bullets.x[0]).toBeCloseTo(595, 9);
  });

  it('aims at the nearest target, if its pattern aims', () => {
    const aimed = pattern({ id: 'aimed', aim: 'player' });
    const bullets = fire({ speed: 0, lifeMs: 10, burst: 'aimed' }, [aimed]);
    stepBullets(bullets, room());
    stepBullets(bullets, room());
    fireBursts(bullets, [{ x: 500, y: 900 }], room(), new Rng(1));
    expect(heading(bullets)).toBeCloseTo(90, 9);
  });

  it('fires on what stops the bullet only when it says so', () => {
    const wall = room([{ x: 560, y: 400, w: 40, h: 200 }]);
    for (const [burstOnHit, count] of [
      [false, 0],
      [true, 4],
    ] as const) {
      const bullets = fire({ speed: 600, burst: 'ring', burstOnHit }, [ring], wall);
      for (let k = 0; k < 10; k++) stepBullets(bullets, wall);
      expect(bullets.count).toBe(0);
      ends(bullets, wall);
      expect(bullets.count).toBe(count);
    }
  });

  it('can burst again, and hits of either kind end it once', () => {
    const middle = pattern({ id: 'middle', speed: 600, lifeMs: 50, burst: 'last' });
    const bullets = fire({ speed: 600, lifeMs: 50, burst: 'middle' }, [middle, last]);
    for (let k = 0; k < 20; k++) {
      stepBullets(bullets, room());
      ends(bullets);
    }
    expect(bullets.count).toBe(2);
    endBullet(bullets, 0, true);
    ends(bullets);
    expect(bullets.count).toBe(1);
  });
});

/** A quiet room, and one Husk in it that never fires. You stand at (640, 580). */
function withHusk(x: number, y: number): { world: World; husk: Enemy } {
  const world = makeWorld(1, 0);
  world.tuning.enemies.warmupMs = 0;
  const husk = createEnemy(0, world.content.enemies.get('husk')!, { x, y }, 0, world.rng);
  husk.idle = -1e6;
  world.enemies.push(husk);
  return { world, husk };
}

/** Puts a pattern into a world's content, so its arms and enemies can use it. */
function add(world: World, changes: Partial<PatternDef> & { id: string }): void {
  (world.content.patterns as Map<string, PatternDef>).set(changes.id, pattern(changes));
}

const fires = (world: World, x: number, y: number, held: boolean): void =>
  step(world, { ...NO_INPUT, aimAt: { x, y }, fire: held });

describe('shells', () => {
  const LOB = { flightMs: 500, landRadius: 40, landDamage: 3 };

  it('fly for their time over everything, and land where you aimed', () => {
    const { world, husk } = withHusk(540, 580);
    husk.def.moveSpeed = 0;
    add(world, { id: 'autocannon', lob: LOB, range: 400 });
    // Straight over the Husk's head, to a spot 200 px off.
    fires(world, 440, 580, true);
    expect(world.shells).toHaveLength(1);
    expect(world.shells[0]).toMatchObject({ side: 'player', age: 0, steps: 30, radius: 40 });
    expect(world.shells[0]!.x1).toBeCloseTo(440, 9);
    expect(world.shells[0]!.y1).toBeCloseTo(580, 9);
    for (let k = 0; k < 30; k++) fires(world, 440, 580, false);
    expect([world.shells.length, world.shells[0]!.age]).toEqual([1, 30]);
    expect(world.tally.shellLandings).toBe(1);
    expect(husk.harm).toBe(0);
    fires(world, 440, 580, false);
    expect(world.shells).toHaveLength(0);
    expect(world.tally.shellLandings).toBe(1);
  });

  it('go no farther than their range, and land clear of walls and cover', () => {
    const { world } = withHusk(100, 100);
    add(world, { id: 'autocannon', lob: LOB, range: 150 });
    fires(world, 640, 100, true);
    const { x0, y0, x1, y1 } = world.shells[0]!;
    // From the gun's mount to its side, along the way it points.
    expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThanOrEqual(150);
    expect(y1).toBeCloseTo(430, 0);
    const block = world.arena.cover[0]!;
    add(world, { id: 'autocannon', lob: LOB, range: 5000 });
    clearAllBullets(world);
    for (let k = 0; k < 8; k++) fires(world, block.x + 3, block.y + block.h / 2, k === 7);
    const shell = world.shells[0]!;
    expect(shell.x1).toBeCloseTo(block.x - 8, 6);
  });

  it('hurt every enemy in the circle, once each', () => {
    const { world, husk } = withHusk(300, 580);
    husk.def.moveSpeed = 0;
    const near = createEnemy(1, husk.def, { x: 300, y: 630 }, 0, world.rng);
    const far = createEnemy(2, husk.def, { x: 300, y: 660 }, 0, world.rng);
    near.idle = far.idle = -1e6;
    world.enemies.push(near, far);
    add(world, { id: 'autocannon', lob: LOB, range: 400 });
    fires(world, 300, 580, true);
    for (let k = 0; k < 40; k++) fires(world, 300, 580, false);
    expect([husk.harm, near.harm, far.harm]).toEqual([3, 3, 0]);
    expect(world.tally.enemyHits).toBe(2);
  });

  it('hurt you where theirs land, unless you have left the circle', () => {
    for (const [leaves, lost] of [
      [false, 2],
      [true, 0],
    ] as const) {
      const { world, husk } = withHusk(300, 580);
      husk.def.moveSpeed = 0;
      husk.idle = 1e6;
      add(world, { id: 'husk-burst', aim: 'player', lob: { ...LOB, landDamage: 2 }, range: 900 });
      step(world, NO_INPUT);
      expect(world.shells[0]).toMatchObject({ side: 'enemy', x1: 640, y1: 580 });
      husk.idle = -1e6;
      for (let k = 0; k < 40; k++) step(world, { ...NO_INPUT, moveY: leaves ? -1 : 0 });
      const { pips } = statsOf(world).armour;
      expect(pipsLeft(world.player.armour, statsOf(world).armour)).toBe(pips - lost);
    }
  });

  it('burst where they land, into bullets of the same side', () => {
    const { world, husk } = withHusk(300, 580);
    husk.def.moveSpeed = 0;
    add(world, { id: 'ring', bulletsPerVolley: 8, spreadDeg: 360, speed: 120 });
    add(world, { id: 'autocannon', lob: LOB, range: 100, burst: 'ring' });
    world.invulnerable = true;
    fires(world, 640, 300, true);
    for (let k = 0; k < 30; k++) fires(world, 640, 300, false);
    expect([world.playerBullets.count, world.enemyBullets.count]).toEqual([8, 0]);
    expect(world.playerBullets.x[0]).toBeCloseTo(world.shells[0]!.x1, 9);
  });

  it('are gone, with every burst to come, when the room is cleared', () => {
    const { world } = withHusk(100, 100);
    add(world, { id: 'autocannon', lob: LOB, range: 400 });
    fires(world, 440, 580, true);
    clearAllBullets(world);
    expect(world.shells).toEqual([]);
  });
});

describe('homing bullets in a world', () => {
  it('follow the nearest enemy that has warmed up, or you', () => {
    const { world, husk } = withHusk(640, 300);
    husk.def.moveSpeed = 0;
    world.tuning.enemies.warmupMs = 200;
    husk.age = 100;
    const fresh = createEnemy(1, husk.def, { x: 400, y: 580 }, 0, world.rng);
    world.enemies.push(fresh);
    add(world, { id: 'autocannon', speed: 300, homing: 90 });
    // Fired up and to the left: the new one is nearer, but cannot be hit yet.
    fires(world, 500, 440, true);
    const before = heading(world.playerBullets);
    fires(world, 500, 440, false);
    expect(heading(world.playerBullets) - before).toBeCloseTo(1.5, 6);
  });
});

describe('a pattern on load', () => {
  const lob = { flightMs: 500, landRadius: 40, landDamage: 1 };
  it.each([
    ['a still bullet with no life', { speed: 0 }, /lifeMs/],
    ['a burstOnHit with no burst', { burstOnHit: true }, /burstOnHit/],
    ['a lob with no range', { lob }, /range/],
    ['a lob that does nothing', { lob: { ...lob, landDamage: 0 }, range: 100 }, /do nothing/],
    ['a lob that homes', { lob, range: 100, homing: 10 }, /hits nothing on its way/],
  ])('refuses %s', (_, changes, message) => {
    const result = PatternDefSchema.safeParse({ ...pattern(), ...changes });
    expect(result.success).toBe(false);
    expect(result.error!.issues.map((issue) => issue.message).join()).toMatch(message);
  });
});
