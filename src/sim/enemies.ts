import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { EnemyDef, Point } from '../data/schemas';
import type { Arena } from './arena';
import { moveBody } from './body';
import { hasHit, passThrough, removeBullet, type BulletStore } from './bullets';
import { bulletMeets } from './hits';
import { createEmitter, isFiring, startPattern, stepEmitter, type Emitter } from './patterns';
import type { Rng } from './rng';
import { STEPS_PER_SECOND, stepsIn } from './time';

/**
 * Enemies, for now only the Husk's 'chase' behaviour. An enemy walks straight
 * at you until it is its preferred range away, always facing you, and fires
 * its patterns in turn, each followed by its cooldown. It does not wait to
 * reach range before firing. There is no pathfinding, so it can snag on cover
 * (plan, risks).
 *
 * A new enemy warms up first: for warmupMs it does nothing, and it can
 * neither hurt nor be hurt. The game draws it flashing.
 */

export interface Enemy {
  /** Its own number, never shared with another enemy in the same world: piercing bullets remember it. */
  readonly id: number;
  /** Its type. The debug panel edits defs in place, so edits reach live enemies. */
  readonly def: EnemyDef;
  x: number;
  y: number;
  /** Where it was at the start of the last step. */
  prevX: number;
  prevY: number;
  /** In radians, like the player's aim. Toward you once it is active. */
  facing: number;
  /** Steps since it appeared: 0 in the step it does. */
  age: number;
  /** Damage taken. It dies once this reaches its health. */
  harm: number;
  /** Steps since your bullet last hit it: 0 in the step it does. Null before the first. */
  sinceHit: number | null;
  /** The entry of def.patterns it fires next. */
  next: number;
  /** Steps since its last pattern ended: 0 in the step that pattern's last volley fires. */
  idle: number;
  readonly emitter: Emitter;
}

/** What enemies read from the world in a step. */
export interface EnemyContext {
  readonly arena: Arena;
  readonly content: Content;
  readonly rng: Rng;
  readonly settings: Tuning['enemies'];
  /** Where you are: what enemies chase and aim at. */
  readonly target: Point;
}

/** Makes enemy `id` at `at`, facing `facing`, at the start of its warmup. */
export function createEnemy(id: number, def: EnemyDef, at: Point, facing: number, rng: Rng): Enemy {
  // Its first pattern comes a random part of a cooldown after it warms up,
  // so enemies that appear together do not fire together.
  const last = def.patterns[def.patterns.length - 1];
  return {
    id,
    def,
    x: at.x,
    y: at.y,
    prevX: at.x,
    prevY: at.y,
    facing,
    age: 0,
    harm: 0,
    sinceHit: null,
    next: 0,
    idle: rng.int(0, Math.floor(stepsIn(last.cooldownMs))),
    emitter: createEmitter(),
  };
}

/** Whether the enemy has warmed up, so it moves, fires, hurts and can be hurt. */
export function isActive(enemy: Enemy, settings: Tuning['enemies']): boolean {
  return enemy.age >= stepsIn(settings.warmupMs);
}

export function isDead(enemy: Enemy): boolean {
  return enemy.harm >= enemy.def.health;
}

/**
 * Ages, moves, turns and fires every enemy for one step. Their bullets go in
 * `bullets`. Returns how many volleys they fired.
 */
export function stepEnemies(enemies: Enemy[], bullets: BulletStore, context: EnemyContext): number {
  for (const enemy of enemies) {
    enemy.prevX = enemy.x;
    enemy.prevY = enemy.y;
    enemy.age += 1;
    if (enemy.sinceHit !== null) enemy.sinceHit += 1;
  }
  let volleys = 0;
  for (const enemy of enemies) {
    if (!isActive(enemy, context.settings)) continue;
    chase(enemy, context);
    volleys += fire(enemy, bullets, context);
  }
  separate(enemies, context.arena);
  return volleys;
}

/**
 * Lets your bullets hit active enemies anywhere along their paths this step.
 * Each hit takes off the bullet's damage. A bullet is used up by its first
 * hit, or a piercing one by the hit after its last pierce; until then it
 * flies on, and never hits the same enemy twice. Of several enemies it meets
 * in one step, it hits the oldest first. Dead enemies are then removed, and
 * added to `dead`. Returns how many hits there were, and how many enemies
 * died.
 */
export function takePlayerFire(
  enemies: Enemy[],
  bullets: BulletStore,
  settings: Tuning['enemies'],
  dead: Enemy[] = [],
): { hits: number; kills: number } {
  let hits = 0;
  let kills = 0;
  // From the end, so the bullet a removal moves into slot i has been checked.
  for (let i = bullets.count - 1; i >= 0; i--) {
    for (const enemy of enemies) {
      if (!isActive(enemy, settings) || isDead(enemy) || hasHit(bullets, i, enemy.id)) continue;
      if (!bulletMeets(bullets, i, enemy, enemy.def.radius)) continue;
      enemy.harm += bullets.damage[i];
      enemy.sinceHit = 0;
      hits += 1;
      if (passThrough(bullets, i, enemy.id)) continue;
      removeBullet(bullets, i);
      break;
    }
  }
  for (let k = enemies.length - 1; k >= 0; k--) {
    const enemy = enemies[k];
    if (!enemy || !isDead(enemy)) continue;
    enemies.splice(k, 1);
    dead.push(enemy);
    kills += 1;
  }
  return { hits, kills };
}

/** Walks toward the target until within range, then turns to face it. */
function chase(enemy: Enemy, { target, arena }: EnemyContext): void {
  const { def } = enemy;
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const distance = Math.hypot(dx, dy);
  const gap = distance - def.preferredRange;
  if (gap > 0) {
    // Never past its range in one step.
    const length = Math.min(gap, def.moveSpeed / STEPS_PER_SECOND) / distance;
    moveBody(enemy, dx * length, dy * length, def.radius, arena);
  }
  const ax = target.x - enemy.x;
  const ay = target.y - enemy.y;
  if (ax !== 0 || ay !== 0) enemy.facing = Math.atan2(ay, ax);
}

/**
 * Starts the next pattern once the last one's cooldown has passed, and fires
 * the volleys due. Its bullets start at the enemy's edge. Returns how many
 * volleys fired.
 */
function fire(enemy: Enemy, bullets: BulletStore, context: EnemyContext): number {
  const { def, emitter } = enemy;
  const entries = def.patterns;
  if (!isFiring(emitter)) {
    enemy.idle += 1;
    const previous = entries[(enemy.next + entries.length - 1) % entries.length];
    if (enemy.idle >= stepsIn(previous.cooldownMs)) {
      const { patternId } = entries[enemy.next];
      const pattern = context.content.patterns.get(patternId);
      // parseContent refuses enemies that use a missing pattern.
      if (!pattern) throw new Error(`no "${patternId}" pattern`);
      startPattern(emitter, pattern);
      enemy.next = (enemy.next + 1) % entries.length;
    }
  }
  if (!isFiring(emitter)) return 0;
  const muzzle = {
    x: enemy.x,
    y: enemy.y,
    facing: enemy.facing,
    reach: def.radius,
    target: context.target,
  };
  const volleys = stepEmitter(emitter, muzzle, bullets, context.arena, context.rng);
  if (!isFiring(emitter)) enemy.idle = 0;
  return volleys;
}

/**
 * Pushes overlapping enemies apart, half each, so two never stack into what
 * looks like one. Two exactly on top of each other part along x.
 */
function separate(enemies: Enemy[], arena: Arena): void {
  for (let a = 0; a < enemies.length; a++) {
    for (let b = a + 1; b < enemies.length; b++) {
      const one = enemies[a];
      const two = enemies[b];
      const dx = two.x - one.x;
      const dy = two.y - one.y;
      const distance = Math.hypot(dx, dy);
      const overlap = one.def.radius + two.def.radius - distance;
      if (overlap <= 0) continue;
      const ux = distance > 0 ? dx / distance : 1;
      const uy = distance > 0 ? dy / distance : 0;
      const half = overlap / 2;
      moveBody(one, -ux * half, -uy * half, one.def.radius, arena);
      moveBody(two, ux * half, uy * half, two.def.radius, arena);
    }
  }
}
