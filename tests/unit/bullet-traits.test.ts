import { describe, expect, it } from 'vitest';
import {
  createBulletStore,
  hasHit,
  passThrough,
  removeBullet,
  spawnBullet,
  stepBullets,
  type BulletStore,
} from '../../src/sim/bullets';
import { HIT_MEMORY } from '../../src/sim/limits';
import { createEmitter, startPattern, stepEmitter } from '../../src/sim/patterns';
import { Rng } from '../../src/sim/rng';
import { muzzle, pattern, room } from './patternRun';

/** Fires one bullet of a pattern heading right from (500, 500), and returns its store. */
function fire(changes: Parameters<typeof pattern>[0], reach = 0): BulletStore {
  const bullets = createBulletStore(16);
  const emitter = createEmitter();
  startPattern(emitter, pattern(changes));
  stepEmitter(emitter, muzzle({ reach }), bullets, room(), new Rng(1));
  return bullets;
}

/** Steps the bullets n times. */
const steps = (bullets: BulletStore, n: number) => {
  for (let k = 0; k < n; k++) stepBullets(bullets, room());
};

describe('range', () => {
  it('ends a bullet once it has flown exactly that far', () => {
    // 600 px/s is 10 px a step: 100 px takes 10 steps.
    const bullets = fire({ speed: 600, range: 100 });
    steps(bullets, 10);
    expect(bullets.count).toBe(1);
    expect(bullets.x[0]).toBe(600);
    expect(bullets.range[0]).toBe(0);
    steps(bullets, 1);
    expect(bullets.count).toBe(0);
  });

  it('stops its last stretch at the range, not a step past it', () => {
    const bullets = fire({ speed: 600, range: 95 });
    steps(bullets, 9);
    expect(bullets.x[0]).toBeCloseTo(590, 9);
    steps(bullets, 1);
    expect(bullets.x[0]).toBeCloseTo(595, 9);
    expect(bullets.prevX[0]).toBeCloseTo(590, 9);
    steps(bullets, 1);
    expect(bullets.count).toBe(0);
  });

  it('counts from the end of the gun', () => {
    const bullets = fire({ speed: 600, range: 100 }, 30);
    expect(bullets.x[0]).toBe(530);
    steps(bullets, 10);
    expect(bullets.x[0]).toBe(630);
    steps(bullets, 1);
    expect(bullets.count).toBe(0);
  });

  it('is unlimited when the pattern has none', () => {
    const bullets = fire({ speed: 600 });
    expect(bullets.range[0]).toBe(Infinity);
    steps(bullets, 40);
    expect(bullets.count).toBe(1);
    expect(bullets.x[0]).toBe(900);
  });
});

describe('piercing', () => {
  it('comes from the pattern, with its damage', () => {
    const bullets = fire({ pierce: 3, damage: 2 });
    expect([bullets.pierce[0], bullets.hits[0], bullets.damage[0]]).toEqual([3, 0, 2]);
  });

  it('lets a bullet pass through as many enemies as it has pierces, remembering each', () => {
    const bullets = fire({ pierce: 2 });
    expect(passThrough(bullets, 0, 7)).toBe(true);
    expect(passThrough(bullets, 0, 3)).toBe(true);
    expect([hasHit(bullets, 0, 7), hasHit(bullets, 0, 3), hasHit(bullets, 0, 5)]).toEqual([
      true,
      true,
      false,
    ]);
    // The third enemy uses it up: the caller removes it.
    expect(passThrough(bullets, 0, 5)).toBe(false);
  });

  it('is used up by the first enemy without any pierces', () => {
    const bullets = fire({});
    expect(passThrough(bullets, 0, 0)).toBe(false);
    expect(hasHit(bullets, 0, 0)).toBe(false);
  });

  it('never passes through more enemies than a bullet can remember', () => {
    const bullets = createBulletStore(2);
    spawnBullet(bullets, 0, 0, 0, 0, 1, { damage: 1, range: Infinity, pierce: 99 });
    expect(bullets.pierce[0]).toBe(HIT_MEMORY - 1);
  });

  it('keeps each bullet its own memory when another is removed', () => {
    const bullets = createBulletStore(4);
    for (let i = 0; i < 3; i++) {
      spawnBullet(bullets, 0, 0, 0, 0, 1, { damage: 1, range: Infinity, pierce: 3 });
    }
    passThrough(bullets, 0, 10);
    passThrough(bullets, 2, 20);
    passThrough(bullets, 2, 21);
    // The last bullet moves into the first one's place, memory and all.
    removeBullet(bullets, 0);
    expect([hasHit(bullets, 0, 20), hasHit(bullets, 0, 21), hasHit(bullets, 0, 10)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(bullets.hits[0]).toBe(2);
    expect(bullets.hits[1]).toBe(0);
  });
});
