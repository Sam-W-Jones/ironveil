import type { PatternDef, Point } from '../data/schemas';
import type { Arena } from './arena';
import { carryBullet, spawnBullet, type BulletStore, type BulletTraits } from './bullets';
import type { Rng } from './rng';
import { STEPS_PER_SECOND } from './time';

/**
 * The pattern runner: it turns pattern data into bullets (handover). Every
 * shooter fires through an emitter, the player's gun and every enemy alike.
 * Start a pattern on the emitter, then step the emitter once each step, and
 * it fires the pattern's volleys on time from wherever the shooter is.
 */

/** One shooter's emitter: the pattern it is firing and how far through it is. */
export interface Emitter {
  /** The pattern under way, or null when the emitter is idle. */
  pattern: PatternDef | null;
  /** Steps since the pattern started: 0 in the step it starts. */
  age: number;
  /** How many of the pattern's volleys have been fired. */
  fired: number;
  /** Each bullet's damage: the pattern's, unless a charged shot set its own. */
  damage: number;
}

/** Where a shooter is, and which way it faces, in the step its emitter fires. */
export interface Muzzle {
  readonly x: number;
  readonly y: number;
  /** In radians. A 'fixed' pattern is centred on it. */
  readonly facing: number;
  /** How far out from (x, y) bullets start, such as the length of a gun. */
  readonly reach: number;
  /** What a 'player' pattern aims at. With none, it aims like a 'fixed' one. */
  readonly target: Point | null;
}

export function createEmitter(): Emitter {
  return { pattern: null, age: 0, fired: 0, damage: 1 };
}

/**
 * Starts a pattern from its first volley, dropping any pattern still under
 * way. Its bullets do `damage`, the pattern's own unless given.
 */
export function startPattern(emitter: Emitter, pattern: PatternDef, damage = pattern.damage): void {
  emitter.pattern = pattern;
  emitter.age = 0;
  emitter.fired = 0;
  emitter.damage = damage;
}

/** A pattern's weakest form, as an offline arm fires it: one bullet, once, at its centre. */
export function singleShot(pattern: PatternDef): PatternDef {
  return { ...pattern, bulletsPerVolley: 1, spreadDeg: 0, volleys: 1 };
}

export function isFiring(emitter: Emitter): boolean {
  return emitter.pattern !== null;
}

/**
 * Fires the volleys due in this step. Volley k is due k × volleyIntervalMs
 * after the pattern starts and fires in the first step at or after that, so
 * the first fires in the step the pattern starts. The emitter is idle again
 * once the last volley has fired. Returns how many volleys fired.
 */
export function stepEmitter(
  emitter: Emitter,
  muzzle: Muzzle,
  bullets: BulletStore,
  arena: Arena,
  rng: Rng,
): number {
  const { pattern } = emitter;
  if (!pattern) return 0;
  // In whole numbers, so a volley due exactly on a step is never put a step
  // late by rounding: the 51st of a 37 ms pattern is due in step 111.
  const due = (volley: number) =>
    emitter.age * 1000 >= volley * pattern.volleyIntervalMs * STEPS_PER_SECOND;
  const before = emitter.fired;
  const traits: BulletTraits = {
    damage: emitter.damage,
    range: pattern.range ?? Infinity,
    pierce: pattern.pierce,
  };
  while (emitter.fired < pattern.volleys && due(emitter.fired)) {
    fireVolley(pattern, emitter.fired, muzzle, traits, bullets, arena, rng);
    emitter.fired += 1;
  }
  const fired = emitter.fired - before;
  if (emitter.fired >= pattern.volleys) emitter.pattern = null;
  else emitter.age += 1;
  return fired;
}

/**
 * The angle of bullet i in a volley, in radians from the volley's centre. An
 * arc runs evenly from one edge to the other, so an odd number of bullets
 * puts one on the centre. A full ring spaces them evenly all the way round,
 * starting on the centre.
 */
export function spreadOffset(
  pattern: Pick<PatternDef, 'bulletsPerVolley' | 'spreadDeg'>,
  i: number,
): number {
  const n = pattern.bulletsPerVolley;
  if (n === 1) return 0;
  const spread = radians(pattern.spreadDeg);
  if (pattern.spreadDeg >= 360) return (spread * i) / n;
  return -spread / 2 + (spread * i) / (n - 1);
}

/** Fires volley `volley` of a pattern: all its bullets, at once. */
function fireVolley(
  pattern: PatternDef,
  volley: number,
  muzzle: Muzzle,
  traits: BulletTraits,
  bullets: BulletStore,
  arena: Arena,
  rng: Rng,
): void {
  // The emitter turns by spinDegPerSec for each second since the first volley.
  const spin = radians((pattern.spinDegPerSec * volley * pattern.volleyIntervalMs) / 1000);
  const centre = aimOf(pattern, muzzle, rng) + spin;
  for (let i = 0; i < pattern.bulletsPerVolley; i++) {
    const angle = centre + spreadOffset(pattern, i);
    const { speed, bulletRadius } = pattern;
    // A full store fires nothing more until bullets leave it.
    if (!spawnBullet(bullets, muzzle.x, muzzle.y, angle, speed, bulletRadius, traits)) return;
    const reach = muzzle.reach;
    carryBullet(
      bullets,
      bullets.count - 1,
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
      arena,
    );
  }
}

/** The centre of the next volley, in radians. */
function aimOf(pattern: PatternDef, muzzle: Muzzle, rng: Rng): number {
  switch (pattern.aim) {
    case 'fixed':
      return muzzle.facing;
    case 'random':
      return rng.next() * 2 * Math.PI;
    case 'player': {
      const { target } = muzzle;
      if (!target) return muzzle.facing;
      const dx = target.x - muzzle.x;
      const dy = target.y - muzzle.y;
      return dx === 0 && dy === 0 ? muzzle.facing : Math.atan2(dy, dx);
    }
  }
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
