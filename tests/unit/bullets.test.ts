import { describe, expect, it } from 'vitest';
import type { Arena } from '../../src/sim/arena';
import {
  carryBullet,
  createBulletStore,
  PLAIN_BULLET,
  removeBullet,
  spawnBullet,
  stepBullets,
  type BulletStore,
} from '../../src/sim/bullets';
import { fadeOf } from '../../src/sim/bulletStore';
import { MIN_BLOCK_SIZE } from '../../src/sim/limits';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { arena, reach } from './playerRoom';

/** The test room's floor runs from 20 to 380 across and 20 to 280 down. */
const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
const UP = -Math.PI / 2;
/** The speed, in px/s, that moves a bullet this many pixels a step. */
const perStep = (px: number) => px * STEPS_PER_SECOND;

function store(...bullets: [x: number, y: number, angle: number, speed: number][]): BulletStore {
  const made = createBulletStore(64);
  for (const [x, y, angle, speed] of bullets) spawnBullet(made, x, y, angle, speed, 5);
  return made;
}

/** The live bullets' centres, in index order. */
const centres = (bullets: BulletStore) =>
  Array.from({ length: bullets.count }, (_, i) => ({ x: bullets.x[i], y: bullets.y[i] }));

/** Every typed array in the store, by name, so no property is forgotten. */
const columns = (bullets: BulletStore) =>
  Object.entries(bullets).filter((entry): entry is [string, Float64Array] => {
    return entry[1] instanceof Float64Array;
  });

function run(bullets: BulletStore, room: Arena, steps: number, afterEach?: () => void) {
  for (let i = 0; i < steps; i++) {
    stepBullets(bullets, room);
    afterEach?.();
  }
}

describe('spawnBullet', () => {
  it('adds a bullet at its start, heading its way at its speed per step', () => {
    const bullets = createBulletStore(4);
    expect(spawnBullet(bullets, 100, 150, DOWN, perStep(2), 5)).toBe(true);
    expect(bullets.count).toBe(1);
    expect([bullets.x[0], bullets.y[0], bullets.prevX[0], bullets.prevY[0]]).toEqual([
      100, 150, 100, 150,
    ]);
    expect(bullets.vx[0]).toBeCloseTo(0, 12);
    expect(bullets.vy[0]).toBe(2);
    expect(bullets.radius[0]).toBe(5);
    expect(bullets.damage[0]).toBe(1);
  });

  it('keeps the damage it is given', () => {
    const bullets = createBulletStore(4);
    spawnBullet(bullets, 100, 150, DOWN, 0, 5, { ...PLAIN_BULLET, damage: 3 });
    expect(bullets.damage[0]).toBe(3);
  });

  it('adds nothing once the store is full', () => {
    const bullets = createBulletStore(2);
    spawnBullet(bullets, 1, 1, 0, 0, 1);
    spawnBullet(bullets, 2, 2, 0, 0, 1);
    expect(spawnBullet(bullets, 3, 3, 0, 0, 1)).toBe(false);
    expect(bullets.count).toBe(2);
    expect(Array.from(bullets.x)).toEqual([1, 2]);
  });
});

describe('stepBullets', () => {
  it('moves each bullet by its velocity and remembers where the step began', () => {
    const bullets = store([100, 100, RIGHT, perStep(3)], [200, 200, UP, perStep(2)]);
    run(bullets, arena(), 2);
    expect(bullets.x[0]).toBe(106);
    expect(bullets.prevX[0]).toBe(103);
    expect(bullets.y[1]).toBe(196);
    expect(bullets.prevY[1]).toBe(198);
  });

  it.each([
    ['right', 374, 150, RIGHT],
    ['left', 26, 150, LEFT],
    ['bottom', 150, 274, DOWN],
    ['top', 150, 26, UP],
  ])('removes a bullet the step it reaches into the %s wall', (_wall, x, y, angle) => {
    // 1 px a step from 1 px away: after one step it touches, after two it is in.
    const bullets = store([x, y, angle, perStep(1)]);
    run(bullets, arena(), 1);
    expect(bullets.count).toBe(1);
    run(bullets, arena(), 1);
    expect(bullets.count).toBe(0);
  });

  it('keeps a bullet that runs along a wall, touching it', () => {
    const bullets = store([100, 25, RIGHT, perStep(1)]);
    run(bullets, arena(), 100);
    expect(centres(bullets)).toEqual([{ x: 200, y: 25 }]);
  });

  it('removes bullets that hit cover, from whichever side they come', () => {
    const block = { x: 200, y: 100, w: 40, h: 40 };
    const room = arena([block]);
    // Each starts 45 px from a face at 2 px a step, so reaches it in step 23.
    const bullets = store(
      [150, 120, RIGHT, perStep(2)],
      [290, 120, LEFT, perStep(2)],
      [220, 50, DOWN, perStep(2)],
      [220, 190, UP, perStep(2)],
    );
    run(bullets, room, 22, () => {
      for (const centre of centres(bullets)) expect(reach(centre, 5, block)).toBeLessThan(0);
    });
    expect(bullets.count).toBe(4);
    run(bullets, room, 1);
    expect(bullets.count).toBe(0);
  });

  it('never carries a fast bullet through a thin block', () => {
    // From x 100, every path between these angles meets the block.
    const thin = { x: 200, y: 40, w: MIN_BLOCK_SIZE, h: 220 };
    const room = arena([thin]);
    const bullets = createBulletStore(4096);
    for (let degrees = -40; degrees <= 40; degrees += 2) {
      for (let speed = 60; speed <= 3000; speed += 60) {
        spawnBullet(bullets, 100, 150, (degrees * Math.PI) / 180, speed, 2);
      }
    }
    run(bullets, room, 150, () => {
      for (const { x } of centres(bullets)) expect(x + 2).toBeLessThanOrEqual(thin.x);
    });
    expect(bullets.count).toBe(0);
  });

  it('removes a bullet left inside cover, even a still one, but keeps a still one in the open', () => {
    const room = arena([{ x: 200, y: 100, w: 40, h: 40 }]);
    const bullets = store([220, 120, RIGHT, 0], [100, 100, RIGHT, 0]);
    run(bullets, room, 30);
    expect(centres(bullets)).toEqual([{ x: 100, y: 100 }]);
  });

  it('moves the bullet that takes a removed one’s place exactly once in that step', () => {
    const bullets = store(
      [100, 100, RIGHT, perStep(1)],
      [375, 150, RIGHT, perStep(1)],
      [200, 200, DOWN, perStep(1)],
    );
    run(bullets, arena(), 1);
    expect(centres(bullets)).toEqual([
      { x: 101, y: 100 },
      { x: 200, y: 201 },
    ]);
  });
});

describe('fadeOf', () => {
  it('fades a bullet as its range or its life runs out, even one at rest', () => {
    const store = createBulletStore(4);
    const of = (range: number, life: number, speed = 60): number => {
      store.count = 0;
      spawnBullet(store, 0, 0, 0, speed, 4, { ...PLAIN_BULLET, range, life });
      return fadeOf(store, 0, 60, 10);
    };
    expect(of(Infinity, Infinity)).toBe(1);
    expect(of(60, 10)).toBe(1);
    expect(of(15, Infinity)).toBe(0.25);
    expect(of(Infinity, 5)).toBe(0.5);
    expect(of(15, 5)).toBe(0.25);
    expect(of(Infinity, 300, 0)).toBe(1);
    expect(of(Infinity, 5, 0)).toBe(0.5);
    // With no time to fade in, it is whole until it goes.
    expect(fadeOf(store, 0, 0, 0)).toBe(1);
  });
});

describe('removeBullet', () => {
  it('moves the last bullet, with every property, into the gap', () => {
    const bullets = createBulletStore(8);
    for (let i = 0; i < 3; i++) {
      spawnBullet(bullets, 100 + 10 * i, 100 + 20 * i, i, 30 * i, i + 1, {
        damage: i + 2,
        range: 500 + i,
        pierce: i,
      });
    }
    stepBullets(bullets, arena([]));
    const last = Object.fromEntries(columns(bullets).map(([name, values]) => [name, values[2]]));
    const second = Object.fromEntries(columns(bullets).map(([name, values]) => [name, values[1]]));

    removeBullet(bullets, 0);
    expect(bullets.count).toBe(2);
    for (const [name, values] of columns(bullets)) {
      expect(values[0], name).toBe(last[name]);
      expect(values[1], name).toBe(second[name]);
    }
  });

  it('just shortens the store when the last bullet goes', () => {
    const bullets = store([100, 100, RIGHT, 0], [200, 200, RIGHT, 0]);
    removeBullet(bullets, 1);
    expect(centres(bullets)).toEqual([{ x: 100, y: 100 }]);
  });
});

describe('carryBullet', () => {
  it('moves a bullet at once, and draws it from where it lands', () => {
    const bullets = store([100, 100, RIGHT, perStep(2)]);
    expect(carryBullet(bullets, 0, 24, -10, arena([]))).toBe(true);
    expect([bullets.x[0], bullets.y[0], bullets.prevX[0], bullets.prevY[0]]).toEqual([
      124, 90, 124, 90,
    ]);
    // Its own movement starts from there.
    stepBullets(bullets, arena([]));
    expect(centres(bullets)).toEqual([{ x: 126, y: 90 }]);
  });

  it('removes a bullet that would pass a block on the way, however thin', () => {
    // A 16 px block from 120 to 136, wholly crossed by the 60 px carry.
    const thin = { x: 120, y: 60, w: MIN_BLOCK_SIZE, h: 80 };
    const bullets = store([100, 100, RIGHT, 0], [300, 200, RIGHT, 0]);
    expect(carryBullet(bullets, 0, 60, 0, arena([thin]))).toBe(false);
    // The other bullet took its place, untouched.
    expect(centres(bullets)).toEqual([{ x: 300, y: 200 }]);
  });

  it('removes a bullet carried into a wall', () => {
    const bullets = store([360, 100, RIGHT, 0]);
    expect(carryBullet(bullets, 0, 30, 0, arena([]))).toBe(false);
    expect(bullets.count).toBe(0);
  });
});
