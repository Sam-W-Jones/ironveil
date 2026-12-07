import { describe, expect, it } from 'vitest';
import { createBulletStore, spawnBullet, type BulletStore } from '../../src/sim/bullets';
import {
  buildBulletGrid,
  createBulletGrid,
  queryBulletGrid,
  type BulletGrid,
} from '../../src/sim/grid';
import { createRng } from '../../src/sim/rng';

/**
 * Every bullet that reaches into the circle, found by checking each one.
 * Reaching in means the centres are closer than the two radii added up.
 */
function bruteForce(bullets: BulletStore, x: number, y: number, radius: number): number[] {
  const hits: number[] = [];
  for (let i = 0; i < bullets.count; i++) {
    const dx = bullets.x[i] - x;
    const dy = bullets.y[i] - y;
    const touch = radius + bullets.radius[i];
    if (dx * dx + dy * dy < touch * touch) hits.push(i);
  }
  return hits;
}

/** What the grid finds, sorted so it can be compared with brute force. */
function gridFinds(grid: BulletGrid, bullets: BulletStore, x: number, y: number, radius: number) {
  const out = new Int32Array(bullets.capacity);
  const found = queryBulletGrid(grid, bullets, x, y, radius, out);
  return Array.from(out.subarray(0, found)).sort((a, b) => a - b);
}

/** A store holding still bullets at the given places, all of one radius. */
function bulletsAt(radius: number, ...places: [number, number][]): BulletStore {
  const bullets = createBulletStore(64);
  for (const [x, y] of places) spawnBullet(bullets, x, y, 0, 0, radius);
  return bullets;
}

describe('the bullet grid', () => {
  it('finds every hit brute force finds, and nothing else', () => {
    const rng = createRng(11);
    const between = (min: number, max: number) => min + rng.next() * (max - min);
    let hits = 0;
    let misses = 0;
    for (let trial = 0; trial < 60; trial++) {
      const width = rng.int(100, 1500);
      const height = rng.int(100, 900);
      const cellSize = [8, 16, 64, 100, 333][trial % 5];
      const bullets = createBulletStore(600);
      // Some bullets sit outside the room, as one might for a step before it is removed.
      for (let i = rng.int(0, 600); i > 0; i--) {
        const radius = rng.int(0, 3) === 0 ? 0 : between(1, 16);
        spawnBullet(bullets, between(-60, width + 60), between(-60, height + 60), 0, 0, radius);
      }
      const grid = createBulletGrid(width, height, bullets.capacity, cellSize);
      buildBulletGrid(grid, bullets);
      for (let query = 0; query < 40; query++) {
        const x = between(-80, width + 80);
        const y = between(-80, height + 80);
        const radius = rng.int(0, 4) === 0 ? 0 : between(0, 60);
        const expected = bruteForce(bullets, x, y, radius);
        expect(gridFinds(grid, bullets, x, y, radius), `trial ${trial}, query ${query}`).toEqual(
          expected,
        );
        hits += expected.length;
        if (expected.length === 0) misses += 1;
      }
    }
    // Both outcomes must come up often, or this test proves little.
    expect(hits).toBeGreaterThan(1000);
    expect(misses).toBeGreaterThan(200);
  });

  it('counts a bullet that reaches in, not one that only touches', () => {
    // 6 across and 8 down is exactly 10 apart: two radii of 5 only touch.
    const bullets = bulletsAt(5, [100, 100]);
    const grid = createBulletGrid(400, 300, bullets.capacity);
    buildBulletGrid(grid, bullets);
    expect(gridFinds(grid, bullets, 106, 108, 5)).toEqual([]);
    expect(gridFinds(grid, bullets, 106, 108, 5.001)).toEqual([0]);
  });

  it('reaches as far as the biggest bullet does, cells away', () => {
    const bullets = bulletsAt(40, [8, 8]);
    const grid = createBulletGrid(400, 300, bullets.capacity, 16);
    buildBulletGrid(grid, bullets);
    expect(gridFinds(grid, bullets, 45, 8, 1)).toEqual([0]);
    expect(gridFinds(grid, bullets, 50, 8, 1)).toEqual([]);
  });

  it('writes only as many hits as fit, and says how many it wrote', () => {
    const bullets = bulletsAt(5, ...Array.from({ length: 10 }, () => [50, 50] as [number, number]));
    const grid = createBulletGrid(400, 300, bullets.capacity);
    buildBulletGrid(grid, bullets);
    const out = new Int32Array(4);
    expect(queryBulletGrid(grid, bullets, 50, 50, 1, out)).toBe(4);
    expect(new Set(out).size).toBe(4);
  });

  it('holds only what the store held at the last build', () => {
    const bullets = bulletsAt(5, [50, 50]);
    const grid = createBulletGrid(400, 300, bullets.capacity);
    buildBulletGrid(grid, bullets);
    bullets.x[0] = 300;
    buildBulletGrid(grid, bullets);
    expect(gridFinds(grid, bullets, 50, 50, 1)).toEqual([]);
    expect(gridFinds(grid, bullets, 300, 50, 1)).toEqual([0]);
    bullets.count = 0;
    buildBulletGrid(grid, bullets);
    expect(gridFinds(grid, bullets, 300, 50, 1)).toEqual([]);
  });
});
