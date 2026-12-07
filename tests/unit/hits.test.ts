import { describe, expect, it } from 'vitest';
import { createBulletStore, spawnBullet, type BulletStore } from '../../src/sim/bullets';
import { buildBulletGrid, createBulletGrid } from '../../src/sim/grid';
import { findHit, moversMeet, type Mover } from '../../src/sim/hits';
import { Rng } from '../../src/sim/rng';

/**
 * Puts a bullet that moved from (fromX, fromY) to (x, y) in the last step,
 * as if stepBullets had moved it.
 */
function moved(store: BulletStore, fromX: number, fromY: number, x: number, y: number, r = 5) {
  spawnBullet(store, x, y, Math.atan2(y - fromY, x - fromX), 0, r);
  const i = store.count - 1;
  store.prevX[i] = fromX;
  store.prevY[i] = fromY;
}

const still = (x: number, y: number): Mover => ({ x, y, prevX: x, prevY: y });

/** The index findHit returns for a circle of radius 4, with a fresh grid. */
function hitIn(store: BulletStore, circle: Mover, width = 400, height = 300, cellSize = 64) {
  const grid = createBulletGrid(width, height, store.capacity, cellSize);
  buildBulletGrid(grid, store);
  return findHit(grid, store, circle, 4, new Int32Array(store.capacity));
}

describe('findHit', () => {
  it('finds a bullet that crossed the circle during the step', () => {
    const store = createBulletStore(4);
    moved(store, 100, 150, 300, 150);
    expect(hitIn(store, still(200, 150))).toBe(0);
  });

  it('misses a bullet that passed by, however fast', () => {
    const store = createBulletStore(4);
    moved(store, 100, 160, 300, 160);
    expect(hitIn(store, still(200, 150))).toBe(-1);
  });

  it('does not count a path that only touches the circle', () => {
    const store = createBulletStore(4);
    // Closest at 9 px, exactly the two radii.
    moved(store, 100, 159, 300, 159);
    expect(hitIn(store, still(200, 150))).toBe(-1);
  });

  it('finds a still bullet the circle moved through', () => {
    const store = createBulletStore(4);
    moved(store, 200, 150, 200, 150);
    expect(hitIn(store, { x: 250, y: 150, prevX: 150, prevY: 150 })).toBe(0);
  });

  it('goes by how the two moved against each other', () => {
    // Side by side 8 px apart, moving together: always reaching.
    const together = createBulletStore(4);
    moved(together, 100, 158, 150, 158);
    expect(hitIn(together, { x: 150, y: 150, prevX: 100, prevY: 150 })).toBe(0);
    // A bullet that ends where the circle started, after the circle has left.
    const behind = createBulletStore(4);
    moved(behind, 60, 150, 100, 150);
    expect(hitIn(behind, { x: 200, y: 150, prevX: 100, prevY: 150 })).toBe(-1);
  });

  it('finds every hit a check of every bullet finds, and nothing else', () => {
    const rng = new Rng(7);
    const random = (min: number, max: number) => min + rng.next() * (max - min);
    let hits = 0;
    let misses = 0;
    for (let trial = 0; trial < 300; trial++) {
      const store = createBulletStore(400);
      const width = random(200, 800);
      const height = random(200, 800);
      // Mostly slow bullets with a few very fast ones, some from outside the room.
      for (let i = 0; i < 300; i++) {
        const speed = rng.next() < 0.1 ? random(30, 120) : random(0, 6);
        const heading = random(0, 2 * Math.PI);
        const x = random(-50, width + 50);
        const y = random(-50, height + 50);
        moved(
          store,
          x - Math.cos(heading) * speed,
          y - Math.sin(heading) * speed,
          x,
          y,
          random(1, 12),
        );
      }
      const x = random(0, width);
      const y = random(0, height);
      const circle = { x, y, prevX: x - random(-15, 15), prevY: y - random(-15, 15) };
      const cell = [16, 64, 200][trial % 3]!;
      const found = hitIn(store, circle, width, height, cell);

      const all = Array.from({ length: store.count }, (_, i) => i).filter((i) =>
        bruteForceMeets(store, i, circle),
      );
      if (all.length > 0) {
        hits += 1;
        expect(all, `trial ${trial}`).toContain(found);
      } else {
        misses += 1;
        expect(found, `trial ${trial}`).toBe(-1);
      }
    }
    // Both outcomes must come up often, or the comparison proves little.
    expect(hits).toBeGreaterThan(50);
    expect(misses).toBeGreaterThan(50);
  });
});

describe('moversMeet', () => {
  const going = (fromX: number, fromY: number, x: number, y: number): Mover => ({
    x,
    y,
    prevX: fromX,
    prevY: fromY,
  });

  it('finds two circles that passed through each other during the step', () => {
    // They swap places: far apart at both ends, on top of each other half way.
    expect(moversMeet(going(0, 0, 100, 0), going(100, 0, 0, 0), 18)).toBe(true);
  });

  it('misses circles whose closest moment is not closer than touching', () => {
    expect(moversMeet(going(0, 0, 100, 0), going(100, 18, 0, 18), 18)).toBe(false);
    expect(moversMeet(going(0, 0, 100, 0), going(100, 17.9, 0, 17.9), 18)).toBe(true);
  });

  it('finds circles already touching that stood still', () => {
    expect(moversMeet(still(0, 0), still(10, 0), 18)).toBe(true);
    expect(moversMeet(still(0, 0), still(30, 0), 18)).toBe(false);
  });
});

/**
 * Whether bullet i's path came within reach of the circle's: the gap between
 * them, sampled finely over the step, then refined around its smallest.
 */
function bruteForceMeets(store: BulletStore, i: number, circle: Mover): boolean {
  const gap = (t: number) => {
    const bx = store.prevX[i] + (store.x[i] - store.prevX[i]) * t;
    const by = store.prevY[i] + (store.y[i] - store.prevY[i]) * t;
    const cx = circle.prevX + (circle.x - circle.prevX) * t;
    const cy = circle.prevY + (circle.y - circle.prevY) * t;
    return Math.hypot(bx - cx, by - cy);
  };
  // The gap's square is a parabola in t, so a ternary search finds its least.
  let low = 0;
  let high = 1;
  for (let k = 0; k < 200; k++) {
    const a = low + (high - low) / 3;
    const b = high - (high - low) / 3;
    if (gap(a) < gap(b)) high = b;
    else low = a;
  }
  const least = Math.min(gap(0), gap(1), gap((low + high) / 2));
  return least < 4 + store.radius[i];
}
