import type { Point } from '../data/schemas';
import { bodyFits } from './body';
import { createEnemy, type Enemy, type EnemyContext } from './enemies';
import { MAX_ENEMIES } from './limits';
import { stepsIn } from './time';

/**
 * Keeps the sandbox's enemies coming (plan): it holds `enemies.count` alive,
 * and each one that dies is replaced respawnMs later, at a seeded spot away
 * from you. The room's first enemies wait respawnMs too. The debug panel's
 * button adds one at once, above the count, and those extra ones are not
 * replaced.
 * In a run only the button's part is used: the room's fight, in waves.ts,
 * brings in the rest, through addEnemy.
 */
export interface Spawner {
  /**
   * One entry per replacement on its way: steps waited, 0 in the step it was
   * ordered. Oldest first. Waits rather than countdowns, so a change to
   * respawnMs applies at once.
   */
  readonly waits: number[];
  /** Enemies the debug panel asked for since the last step. */
  requests: number;
  /** The id the next enemy gets. It counts on across room resets, so ids are never reused. */
  nextId: number;
}

/** How many random spots a spawn tries before taking the best it found. */
const SPOT_TRIES = 32;

export function createSpawner(): Spawner {
  return { waits: [], requests: 0, nextId: 0 };
}

/**
 * Brings in the enemies due this step and orders replacements for any
 * missing. With `auto` off, as in stress mode, it keeps none alive, but the
 * panel's button still works.
 */
export function stepSpawner(
  spawner: Spawner,
  enemies: Enemy[],
  context: EnemyContext,
  auto: boolean,
): void {
  const { waits } = spawner;
  const wanted = auto ? context.settings.count : 0;
  for (let k = 0; k < waits.length; k++) waits[k] += 1;
  while (waits.length > 0 && waits[0] >= stepsIn(context.settings.respawnMs)) {
    // No longer wanted, since the count went down. Otherwise it waits for a
    // spot, trying again next step.
    if (enemies.length < wanted && !spawnEnemy(spawner, enemies, context)) break;
    waits.shift();
  }
  while (enemies.length + waits.length < wanted) waits.push(0);
  for (; spawner.requests > 0; spawner.requests--) spawnEnemy(spawner, enemies, context);
}

/** Drops every replacement on its way, as when the room resets. */
export function clearSpawner(spawner: Spawner): void {
  spawner.waits.length = 0;
}

/**
 * Adds an enemy of a random common type: the elites and bosses come only
 * where a run's fights name them. Returns whether it did: see addEnemy.
 */
function spawnEnemy(spawner: Spawner, enemies: Enemy[], context: EnemyContext): boolean {
  const defs = [...context.content.enemies.values()].filter((def) => def.rank === 'common');
  if (enemies.length >= MAX_ENEMIES || defs.length === 0) return false;
  return addEnemy(spawner, defs[context.rng.int(0, defs.length - 1)].id, enemies, context);
}

/**
 * Adds an enemy of the type with this id, facing you, at a seeded spot away
 * from you, unless the room is full or has no spot for it. Returns whether
 * it did.
 */
export function addEnemy(
  spawner: Spawner,
  enemyId: string,
  enemies: Enemy[],
  context: EnemyContext,
): boolean {
  if (enemies.length >= MAX_ENEMIES) return false;
  const { rng, target } = context;
  const def = context.content.enemies.get(enemyId);
  // parseContent refuses fights that name a missing enemy.
  if (!def) throw new Error(`no "${enemyId}" enemy`);
  const at = findSpot(def.radius, enemies, context);
  if (!at) return false;
  const facing = Math.atan2(target.y - at.y, target.x - at.x);
  enemies.push(createEnemy(spawner.nextId, def, at, facing, rng));
  spawner.nextId += 1;
  return true;
}

/**
 * A random spot where a body of `radius` fits on the floor, clear of cover
 * and of other enemies, at least spawnDistance from you. If none of its tries
 * is that far, as in a room made small in the panel, it takes the farthest
 * one that fits. Null if none fits at all.
 */
function findSpot(radius: number, enemies: Enemy[], context: EnemyContext): Point | null {
  const { arena, rng, target, settings } = context;
  const { floor } = arena;
  const spanX = floor.w - 2 * radius;
  const spanY = floor.h - 2 * radius;
  if (spanX < 0 || spanY < 0) return null;
  let best: Point | null = null;
  let bestDistance = -1;
  for (let k = 0; k < SPOT_TRIES; k++) {
    const spot = {
      x: floor.x + radius + rng.next() * spanX,
      y: floor.y + radius + rng.next() * spanY,
    };
    if (!bodyFits(spot, radius, arena)) continue;
    const crowded = enemies.some(
      (enemy) => Math.hypot(enemy.x - spot.x, enemy.y - spot.y) < enemy.def.radius + radius,
    );
    if (crowded) continue;
    const distance = Math.hypot(spot.x - target.x, spot.y - target.y);
    if (distance >= settings.spawnDistance) return spot;
    if (distance > bestDistance) {
      best = spot;
      bestDistance = distance;
    }
  }
  return best;
}
