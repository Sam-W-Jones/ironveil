import { describe, expect, it } from 'vitest';
import { PatternDefSchema, type PatternDef } from '../../src/data/schemas';
import {
  addPhantom,
  createBulletStore,
  passThrough,
  spawnBullet,
  stepBullets,
  type BulletStore,
} from '../../src/sim/bullets';
import { fireBursts } from '../../src/sim/bursts';
import { eatBullets } from '../../src/sim/eat';
import { createEmitter, startPattern, stepEmitter, type Muzzle } from '../../src/sim/patterns';
import { Rng } from '../../src/sim/rng';
import { openRoom } from './foes';
import { degrees, headings, muzzle, pattern, room } from './patternRun';

/** The abilities a bullet may have since Phase 12, each alone. */

/** Fires one volley of a pattern, from (500, 500) heading right unless told otherwise. */
function fire(
  changes: Partial<PatternDef>,
  { from = {}, arena = room(), others = [] as PatternDef[] } = {} as {
    from?: Partial<Muzzle>;
    arena?: ReturnType<typeof room>;
    others?: PatternDef[];
  },
): BulletStore {
  const bullets = createBulletStore(256, new Map(others.map((def) => [def.id, def])));
  const emitter = createEmitter();
  startPattern(emitter, pattern(changes));
  stepEmitter(emitter, muzzle(from), bullets, arena, new Rng(1));
  return bullets;
}

const fly = (bullets: BulletStore, steps: number, arena = room(), pace = 1) => {
  for (let k = 0; k < steps; k++) stepBullets(bullets, arena, [], pace);
};
const heading = (bullets: BulletStore, i = 0) => degrees(Math.atan2(bullets.vy[i], bullets.vx[i]));

describe('a bullet that bounces', () => {
  it('springs off a wall as many times as it may, and then ends there', () => {
    const bullets = fire({ bounces: 2 }, { from: { facing: Math.PI / 6 } });
    const speed = Math.hypot(bullets.vx[0], bullets.vy[0]);
    // Right wall, then the floor's bottom, then the left one ends it.
    fly(bullets, 60);
    expect(heading(bullets)).toBeCloseTo(150, 6);
    fly(bullets, 60);
    expect(heading(bullets)).toBeCloseTo(-150, 6);
    expect(bullets.bounces[0]).toBe(0);
    expect(Math.hypot(bullets.vx[0], bullets.vy[0])).toBeCloseTo(speed, 9);
    fly(bullets, 60);
    expect(bullets.count).toBe(0);
  });

  it('springs off the face of cover that it met, and tells who asked that it struck', () => {
    const block = { x: 560, y: 300, w: 100, h: 400 };
    const arena = room([block]);
    const bullets = fire({ bounces: 1 }, { arena, from: { facing: 0.2 } });
    const struck: number[] = [];
    for (let k = 0; k < 12; k++)
      stepBullets(bullets, arena, [], 1, (_, __, at) => struck.push(at.x));
    expect(struck).toHaveLength(1);
    expect(struck[0]).toBeGreaterThan(block.x - 4);
    expect(heading(bullets)).toBeCloseTo(degrees(Math.PI - 0.2), 6);
    // It never got inside.
    expect(bullets.x[0]).toBeLessThan(block.x);
  });

  it('goes back out of a corner the way it came', () => {
    const bullets = fire({ bounces: 1 }, { from: { x: 960, y: 960, facing: Math.PI / 4 } });
    fly(bullets, 8);
    expect(heading(bullets)).toBeCloseTo(-135, 6);
  });
});

describe('a bullet that comes back', () => {
  it('turns round once where its range ends, with all of it again', () => {
    const bullets = fire({ range: 100, returns: true });
    fly(bullets, 10);
    expect(bullets.x[0]).toBeCloseTo(600, 9);
    fly(bullets, 10);
    expect(bullets.x[0]).toBeCloseTo(500, 9);
    expect(bullets.count).toBe(1);
    fly(bullets, 1);
    expect(bullets.count).toBe(0);
  });

  it('turns round where cover stops it too, but not past the end of its life', () => {
    const arena = room([{ x: 560, y: 400, w: 40, h: 200 }]);
    const bullets = fire({ returns: true, lifeMs: 200 }, { arena });
    fly(bullets, 11, arena);
    expect(bullets.vx[0]).toBeLessThan(0);
    fly(bullets, 1, arena);
    expect(bullets.count).toBe(1);
    fly(bullets, 1, arena);
    expect(bullets.count).toBe(0);
  });

  it('bounces first, if it does both', () => {
    const bullets = fire({ returns: true, bounces: 1 }, { from: { x: 900 } });
    fly(bullets, 100);
    // Right wall, left wall, and on its way right again.
    expect([bullets.bounces[0], bullets.returns[0]]).toEqual([0, Infinity]);
    fly(bullets, 10);
    expect([bullets.returns[0], Math.round(heading(bullets)) + 0]).toEqual([0, 0]);
  });
});

describe('a bullet that hangs', () => {
  it('slows evenly to rest and waits there until its life is over', () => {
    const bullets = fire({ hangMs: 500, lifeMs: 2000 });
    fly(bullets, 30);
    // Half of what it would have gone, less the first step's share.
    expect(bullets.x[0]).toBeCloseTo(500 + (10 * 29) / 2, 3);
    const rested = bullets.x[0]!;
    fly(bullets, 90);
    expect(bullets.x[0]).toBeCloseTo(rested, 3);
    expect(bullets.count).toBe(1);
    fly(bullets, 1);
    expect(bullets.count).toBe(0);
  });

  it('ends in the same place when it is slowed, and bursts the way it was going', () => {
    const slow = fire({ hangMs: 500, lifeMs: 1000 });
    fly(slow, 60, room(), 0.5);
    // Slower steps are finer ones, so it goes a hair farther.
    expect(slow.x[0]).toBeGreaterThan(640);
    expect(slow.x[0]).toBeLessThan(651);
    const one = pattern({ id: 'one' });
    const down = { facing: Math.PI / 2 };
    const bullets = fire({ hangMs: 100, lifeMs: 200, burst: 'one' }, { others: [one], from: down });
    fly(bullets, 13);
    fireBursts(bullets, [], room(), new Rng(1));
    expect(heading(bullets)).toBeCloseTo(90, 6);
  });
});

describe('a bullet that ends at the aim', () => {
  it('flies no farther than there, nor than its range', () => {
    const from = { reach: 20, target: { x: 620, y: 500 } };
    const near = fire({ endsAtAim: true, range: 400 }, { from });
    fly(near, 10);
    expect(near.x[0]).toBeCloseTo(620, 9);
    fly(near, 1);
    expect(near.count).toBe(0);
    const far = fire({ endsAtAim: true, range: 50 }, { from });
    fly(far, 5);
    expect(far.x[0]).toBeCloseTo(570, 9);
    // With nothing to aim at it has its whole range.
    expect(fire({ endsAtAim: true, range: 300 }).range[0]).toBe(300);
  });
});

describe('where a bullet begins', () => {
  it('at the wall it would have reached, and back to where it was fired from', () => {
    const bullets = fire({ begins: { at: 'wall' } });
    expect(bullets.x[0]).toBeGreaterThan(985);
    expect(bullets.x[0]).toBeLessThan(1000);
    expect(headings(bullets)).toEqual([180]);
    fly(bullets, 60);
    expect(bullets.x[0]).toBeCloseTo(500, 6);
    fly(bullets, 1);
    expect(bullets.count).toBe(0);
  });

  it('at the near side of cover, or for a hollow one at the outer wall', () => {
    const arena = room([{ x: 700, y: 400, w: 60, h: 200 }]);
    expect(fire({ begins: { at: 'wall' } }, { arena }).x[0]).toBeLessThan(700);
    const hollow = fire({ begins: { at: 'wall' }, hollow: true }, { arena });
    expect(hollow.x[0]).toBeGreaterThan(985);
  });

  it('on a ring round the shooter, all of a volley heading for the aim', () => {
    const target = { x: 900, y: 500 };
    const begins = { at: 'ring', radius: 80 } as const;
    const shape = { bulletsPerVolley: 4, spreadDeg: 40 };
    const bullets = fire({ ...shape, begins }, { from: { target } });
    expect(bullets.count).toBe(4);
    for (let i = 0; i < 4; i++) {
      const [x, y] = [bullets.x[i]!, bullets.y[i]!];
      expect(Math.hypot(x - 500, y - 500)).toBeCloseTo(80, 9);
      expect(Math.atan2(bullets.vy[i]!, bullets.vx[i]!)).toBeCloseTo(
        Math.atan2(target.y - y, target.x - x),
        9,
      );
    }
    // The ones with cover in the way are lost.
    const arena = room([{ x: 520, y: 0, w: 480, h: 1000 }]);
    expect(fire({ ...shape, begins }, { arena, from: { target } }).count).toBeLessThan(4);
  });
});

describe('a bullet that eats', () => {
  /** A room with one bullet of yours flying right, and enemy bullets waiting on its way. */
  function table(eats: number, waiting: number) {
    const world = openRoom();
    const traits = { damage: 1, range: Infinity, pierce: 0, eats };
    spawnBullet(world.playerBullets, 300, 300, 0, 600, 4, traits);
    for (let k = 0; k < waiting; k++) spawnBullet(world.enemyBullets, 320 + k * 6, 300, 0, 0, 5);
    return world;
  }

  it('takes out what it meets, so many in all, and flies on', () => {
    const world = table(2, 5);
    let eaten = 0;
    for (let k = 0; k < 10; k++) {
      stepBullets(world.playerBullets, world.arena);
      eaten += eatBullets(world);
    }
    expect([eaten, world.enemyBullets.count, world.playerBullets.count]).toEqual([2, 3, 1]);
  });

  it('eats none twice for two mouths, and leaves a phantom', () => {
    const world = table(9, 1);
    spawnBullet(world.playerBullets, 300, 300, 0, 600, 4, {
      ...{ damage: 1, range: Infinity, pierce: 0, eats: 9 },
    });
    addPhantom(world.enemyBullets, 0, 326, 300, 0, 0);
    for (let k = 0; k < 6; k++) {
      stepBullets(world.playerBullets, world.arena);
      eatBullets(world);
    }
    expect(world.enemyBullets.count).toBe(1);
    expect(world.enemyBullets.phantom[0]).toBeGreaterThan(0);
    expect(world.playerBullets.eats[0]! + world.playerBullets.eats[1]!).toBe(17);
  });
});

describe('a burst on what it first strikes', () => {
  it('goes off at the first enemy a piercing bullet meets, once, and the bullet flies on', () => {
    const ring = pattern({ id: 'ring', bulletsPerVolley: 4, spreadDeg: 360 });
    const changes = { pierce: 3, burst: 'ring', burstOnHit: true };
    const bullets = fire(changes, { others: [ring] });
    expect(passThrough(bullets, 0, 1)).toBe(true);
    expect(passThrough(bullets, 0, 2)).toBe(true);
    fireBursts(bullets, [], room(), new Rng(1));
    expect(bullets.count).toBe(5);
  });
});

describe('a phantom of one', () => {
  it('moves as it does, but eats nothing and never bursts', () => {
    const one = pattern({ id: 'one' });
    const changes = { bounces: 1, returns: true, eats: 4, burst: 'one', burstOnHit: true };
    const bullets = fire(changes, { others: [one] });
    addPhantom(bullets, 0, 500, 500, 10, 0);
    const { bounces, returns, eats, burst } = bullets;
    expect([bounces[1], returns[1], eats[1], burst[1]]).toEqual([1, Infinity, 0, -1]);
  });
});

describe('a pattern that cannot be', () => {
  const lob = { flightMs: 500, landRadius: 40, landDamage: 5 };
  it.each([
    ['a hangMs with no life', { hangMs: 200 }, /lifeMs/],
    ['a hollow one that bounces', { hollow: true, bounces: 1 }, /hollow/],
    [
      'a wall that begins elsewhere',
      { begins: { at: 'wall' }, wall: { width: 90, gap: 9 } },
      /begins/,
    ],
    ['a shell that bounces', { lob, range: 300, bounces: 1 }, /shell/],
    ['a shell that comes back', { lob, range: 300, returns: true }, /shell/],
    ['a shell that eats', { lob, range: 300, eats: 3 }, /shell/],
    ['too many bounces', { bounces: 99 }, /bounces/],
  ])('refuses %s', (_, changes, why) => {
    const { id, ...plain } = pattern();
    expect(() => PatternDefSchema.parse({ id, ...plain, ...changes })).toThrow(why);
  });
});
