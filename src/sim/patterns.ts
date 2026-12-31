import type { PatternDef, Point } from '../data/schemas';
import type { Arena } from './arena';
import { startOf } from './begins';
import { carryBullet, spawnBullet, type BulletStore, type BulletTraits } from './bullets';
import type { Rng } from './rng';
import { launchShell, type Sky } from './shells';
import { STEPS_PER_SECOND, stepsIn } from './time';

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
  /** How many times that it does: see Muzzle. */
  hard: number;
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
  /** How many times its own damage everything that leaves it does, with what bursts from that in turn: see hitScale.ts. 1 when left out. */
  readonly hard?: number;
}

export function createEmitter(): Emitter {
  return { pattern: null, age: 0, fired: 0, damage: 1, hard: 1 };
}

/**
 * Starts a pattern from its first volley, dropping any pattern still under
 * way. Its bullets do `damage`, the pattern's own unless given, and `hard`
 * times that: see Muzzle.
 */
export function startPattern(
  emitter: Emitter,
  pattern: PatternDef,
  damage = pattern.damage,
  hard = 1,
): void {
  emitter.pattern = pattern;
  emitter.age = 0;
  emitter.fired = 0;
  emitter.damage = damage;
  emitter.hard = hard;
}

/**
 * A pattern's weakest form, as an offline arm fires it: one bullet, once, at
 * its centre. A shell that does harm by itself does not burst.
 */
export function singleShot(pattern: PatternDef): PatternDef {
  const { lob, burst } = pattern;
  return {
    ...pattern,
    bulletsPerVolley: 1,
    spreadDeg: 0,
    volleys: 1,
    burst: lob && lob.landDamage > 0 ? undefined : burst,
  };
}

export function isFiring(emitter: Emitter): boolean {
  return emitter.pattern !== null;
}

/**
 * Fires the volleys due in this step. Volley k is due k × volleyIntervalMs
 * after the pattern starts and fires in the first step at or after that, so
 * the first fires in the step the pattern starts. The emitter is idle again
 * once the last volley has fired. Returns how many volleys fired. `sky` is
 * where a pattern that lobs sends its shells: without one, it fires nothing.
 */
export function stepEmitter(
  emitter: Emitter,
  muzzle: Muzzle,
  bullets: BulletStore,
  arena: Arena,
  rng: Rng,
  sky: Sky | null = null,
): number {
  const { pattern } = emitter;
  if (!pattern) return 0;
  const before = emitter.fired;
  const from = emitter.hard === 1 ? muzzle : { ...muzzle, hard: emitter.hard };
  while (isVolleyDue(emitter)) {
    fireVolley(pattern, emitter.fired, emitter.damage, from, bullets, arena, rng, sky);
    emitter.fired += 1;
  }
  const fired = emitter.fired - before;
  if (emitter.fired >= pattern.volleys) emitter.pattern = null;
  else emitter.age += 1;
  return fired;
}

/** Whether a volley fires in the coming stepEmitter. */
export function isVolleyDue({ pattern, age, fired }: Emitter): boolean {
  if (!pattern || fired >= pattern.volleys) return false;
  // In whole numbers, so a volley due exactly on a step is never put a step
  // late by rounding: the 51st of a 37 ms pattern is due in step 111.
  return age * 1000 >= fired * pattern.volleyIntervalMs * STEPS_PER_SECOND;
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

/** How far each bullet flies from the end of the gun: its range, or for one that ends at the aim no farther than there. */
function rangeOf({ range = Infinity, endsAtAim }: PatternDef, { x, y, reach, target }: Muzzle) {
  if (!endsAtAim || !target) return range;
  return Math.min(range, Math.max(1, Math.hypot(target.x - x, target.y - y) - reach));
}

/** What each of a pattern's bullets does besides fly. */
const traitsOf = (
  pattern: PatternDef,
  damage: number,
  range: number,
  hard: number,
): BulletTraits => ({
  damage: damage * hard,
  hard,
  range,
  pierce: pattern.pierce,
  homing: radians(pattern.homing) / STEPS_PER_SECOND,
  life: pattern.lifeMs === undefined ? Infinity : stepsIn(pattern.lifeMs),
  burst: pattern.burst,
  burstOnHit: pattern.burstOnHit,
  piercesShields: pattern.piercesShields,
  hollow: pattern.hollow,
  bounces: pattern.bounces,
  returns: pattern.returns,
  hang: pattern.hangMs === undefined ? 0 : Math.max(1, stepsIn(pattern.hangMs)),
  eats: pattern.eats,
  wander: pattern.wanderMs === undefined ? 0 : Math.max(1, stepsIn(pattern.wanderMs)),
  burns: pattern.burns * hard,
});

/** Fires volley `volley` of a pattern: all its bullets or shells, at once. */
export function fireVolley(
  pattern: PatternDef,
  volley: number,
  damage: number,
  muzzle: Muzzle,
  bullets: BulletStore,
  arena: Arena,
  rng: Rng,
  sky: Sky | null,
): void {
  // The emitter turns by spinDegPerSec for each second since the first volley.
  const turned = radians((pattern.spinDegPerSec * volley * pattern.volleyIntervalMs) / 1000);
  const spin = pattern.mirror && volley % 2 === 1 ? -turned : turned;
  const centre = aimOf(pattern, muzzle, rng) + spin;
  if (pattern.lob) {
    if (sky) lobVolley(pattern, centre, muzzle, arena, sky);
    return;
  }
  const traits = traitsOf(pattern, damage, rangeOf(pattern, muzzle), muzzle.hard ?? 1);
  if (pattern.wall) {
    wallVolley(pattern, centre, muzzle, traits, bullets, arena, rng);
    return;
  }
  const { begins, speed, bulletRadius } = pattern;
  const turn = begins?.at === 'ring' ? rng.next() * 2 * Math.PI : 0;
  for (let i = 0; i < pattern.bulletsPerVolley; i++) {
    const angle = centre + spreadOffset(pattern, i);
    if (begins) {
      const start = startOf({ ...pattern, begins }, i, angle, turn, muzzle, arena);
      if (!start) continue;
      const own = { ...traits, range: Math.min(traits.range, start.range) };
      if (!spawnBullet(bullets, start.x, start.y, start.angle, speed, bulletRadius, own)) return;
      curlBullet(pattern, bullets, rng);
      continue;
    }
    // A full store fires nothing more until bullets leave it.
    if (!spawnBullet(bullets, muzzle.x, muzzle.y, angle, speed, bulletRadius, traits)) return;
    curlBullet(pattern, bullets, rng);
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

/** Sets the newest bullet of a pattern that wanders curving to one side or the other, as far as chance says. */
function curlBullet({ curlDeg }: PatternDef, bullets: BulletStore, rng: Rng): void {
  if (curlDeg === undefined) return;
  const side = rng.next() < 0.5 ? -1 : 1;
  bullets.curl[bullets.count - 1] =
    (side * radians(curlDeg) * (0.5 + 0.5 * rng.next())) / STEPS_PER_SECOND;
}

/**
 * Fires a wall: the bullets start side by side, square to the way they all
 * go, but for those that would be in the gap. One with cover between it and
 * the shooter is lost, as it would be from the end of a gun.
 */
function wallVolley(
  pattern: PatternDef,
  angle: number,
  muzzle: Muzzle,
  traits: BulletTraits,
  bullets: BulletStore,
  arena: Arena,
  rng: Rng,
): void {
  const { wall, bulletsPerVolley: n, speed, bulletRadius } = pattern;
  if (!wall) return;
  const { x, y, reach } = muzzle;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // The gap is always somewhere you could go: over the floor, not in a wall of the room.
  const half = wall.width / 2;
  const { floor } = arena;
  const low = Math.max(
    -half,
    reachTo(x, -sin, floor.x, floor.w),
    reachTo(y, cos, floor.y, floor.h),
  );
  const high = Math.min(
    half,
    -reachTo(x, sin, floor.x, floor.w),
    -reachTo(y, -cos, floor.y, floor.h),
  );
  const room = Math.max(0, high - low - wall.gap);
  const open = low + wall.gap / 2 + rng.next() * room;
  for (let i = 0; i < n; i++) {
    const side = n === 1 ? 0 : wall.width * (i / (n - 1) - 0.5);
    if (Math.abs(side - open) < wall.gap / 2) continue;
    if (!spawnBullet(bullets, x, y, angle, speed, bulletRadius, traits)) return;
    const dx = cos * reach - sin * side;
    const dy = sin * reach + cos * side;
    carryBullet(bullets, bullets.count - 1, dx, dy, arena);
  }
}

/**
 * How far back along one axis a line may run before it leaves the floor: the
 * least s, 0 or less, for which start + s × step is still between from and
 * from + size. -Infinity for a line that never leaves that way.
 */
function reachTo(start: number, step: number, from: number, size: number): number {
  if (step > 1e-9) return Math.min(0, (from - start) / step);
  if (step < -1e-9) return Math.min(0, (from + size - start) / step);
  return -Infinity;
}

/**
 * Lobs a volley: each shell goes its own way from the shooter, as a bullet
 * would, and lands as far off as the target is, or at its range if that is
 * nearer or there is no target.
 */
function lobVolley(
  pattern: PatternDef,
  centre: number,
  muzzle: Muzzle,
  arena: Arena,
  sky: Sky,
): void {
  const { x, y, reach, target } = muzzle;
  const range = pattern.range ?? 0;
  const { reach: fixed } = pattern.lob ?? {};
  const aimed = target ? Math.min(range, Math.hypot(target.x - x, target.y - y)) : range;
  const distance = fixed ?? aimed;
  for (let i = 0; i < pattern.bulletsPerVolley; i++) {
    const angle = centre + spreadOffset(pattern, i);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const from = { x: x + cos * reach, y: y + sin * reach };
    const to = { x: x + cos * distance, y: y + sin * distance };
    launchShell(sky, pattern, from, to, arena, muzzle.hard);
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
