import { expect } from 'vitest';
import { PatternDefSchema, type PatternDef } from '../../src/data/schemas';
import type { Arena } from '../../src/sim/arena';
import { createBulletStore, type BulletStore } from '../../src/sim/bullets';
import {
  createEmitter,
  startPattern,
  stepEmitter,
  type Emitter,
  type Muzzle,
} from '../../src/sim/patterns';
import { Rng } from '../../src/sim/rng';

/** Shared by the pattern tests: a room, patterns, and ways to fire them. */

/** A big open room, so nothing in these tests reaches a wall. */
export const room = (cover: Arena['cover'] = []): Arena => ({
  width: 1000,
  height: 1000,
  floor: { x: 0, y: 0, w: 1000, h: 1000 },
  walls: [],
  cover,
  crates: [],
});

/** A pattern, checked by its schema so it has its defaults, with the given changes. */
export const pattern = (changes: Partial<PatternDef> = {}): PatternDef =>
  PatternDefSchema.parse({
    id: 'test',
    bulletsPerVolley: 1,
    spreadDeg: 0,
    speed: 600,
    volleys: 1,
    volleyIntervalMs: 0,
    aim: 'fixed',
    bulletRadius: 4,
    ...changes,
  });

export const muzzle = (changes: Partial<Muzzle> = {}): Muzzle => ({
  x: 500,
  y: 500,
  facing: 0,
  reach: 0,
  target: null,
  ...changes,
});

export const degrees = (radians: number) => (radians * 180) / Math.PI;

/** Each live bullet's heading in degrees, from 0 up to 360. */
export const headings = (bullets: BulletStore) =>
  Array.from({ length: bullets.count }, (_, i) => {
    const angle = degrees(Math.atan2(bullets.vy[i], bullets.vx[i]));
    return angle < -1e-9 ? angle + 360 : Math.max(0, angle);
  });

/** Starts a pattern and steps its emitter, recording the bullet count after each step. */
export function run(def: PatternDef, steps: number, from = muzzle(), rng = new Rng(1)) {
  const bullets = createBulletStore(4096);
  const emitter = createEmitter();
  startPattern(emitter, def);
  const counts: number[] = [];
  for (let i = 0; i < steps; i++) {
    stepEmitter(emitter, from, bullets, room(), rng);
    counts.push(bullets.count);
  }
  return { bullets, emitter, counts };
}

/** The steps in which new bullets appeared. */
export const volleySteps = (counts: number[]) =>
  counts.flatMap((count, i) => (count > (i === 0 ? 0 : counts[i - 1]!) ? [i] : []));

export const expectAngles = (actual: number[], expected: number[]) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((angle, i) => expect(angle, `bullet ${i}`).toBeCloseTo(expected[i]!, 9));
};

/** An empty store and an idle emitter. */
export function createRun(): { bullets: BulletStore; emitter: Emitter } {
  return { bullets: createBulletStore(4096), emitter: createEmitter() };
}
