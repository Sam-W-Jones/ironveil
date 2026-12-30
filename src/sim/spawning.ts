import type { EnemyDef, Point, TraitDef } from '../data/schemas';
import { bodyFits } from './body';
import { findBossSpot } from './bossSpot';
import { mayPair, traitsThatSuit } from './elites';
import { createEnemy, type Enemy, type EnemyContext, type EnemyExtras } from './enemy';
import { MAX_ENEMIES } from './limits';
import { createPair, dueIn, placeBeside } from './pair';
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
/** How many places round its caller an enemy called in may appear at. */
const NEAR_TRIES = 12;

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

/** Adds an enemy of a random type the sandbox keeps. Returns whether it did: see addEnemy. */
function spawnEnemy(spawner: Spawner, enemies: Enemy[], context: EnemyContext): boolean {
  const defs = [...context.content.enemies.values()].filter((def) => def.sandbox);
  if (enemies.length >= MAX_ENEMIES || defs.length === 0) return false;
  return addEnemy(spawner, defs[context.rng.int(0, defs.length - 1)].id, enemies, context);
}

/**
 * Adds an enemy of the type with this id, facing you, at a seeded spot away
 * from you, unless the room is full or has no spot for it. `elite` is the
 * trait it has, or 'any' for one that suits it, picked by the seed. Returns
 * whether it was added.
 */
export function addEnemy(
  spawner: Spawner,
  enemyId: string,
  enemies: Enemy[],
  context: EnemyContext,
  elite?: string,
): boolean {
  const def = defOf(enemyId, context);
  if (enemies.length + (def.pair ? 2 : 1) > MAX_ENEMIES) return false;
  // A boss arrives in view if the room has a place for it, else like any other.
  const at =
    (def.rank === 'boss' && findBossSpot(def, context)) || findSpot(def.radius, enemies, context);
  if (!at) return false;
  add(spawner, def, at, enemies, context, {
    traits: traitsFor(def, elite, context),
    threat: context.threat,
  });
  return true;
}

/**
 * Adds an enemy called in by another: beside it if there is a place, or else
 * anywhere, as addEnemy. Returns whether there was one.
 */
export function addNear(
  spawner: Spawner,
  enemyId: string,
  caller: Enemy,
  context: EnemyContext,
): boolean {
  const { enemies, rng, arena, settings } = context;
  if (enemies.length >= MAX_ENEMIES) return false;
  const def = defOf(enemyId, context);
  const distance = caller.def.radius + settings.summonGap + def.radius;
  const first = rng.next() * 2 * Math.PI;
  let at: Point | null = null;
  for (let k = 0; k < NEAR_TRIES && !at; k++) {
    const angle = first + (2 * Math.PI * k) / NEAR_TRIES;
    const spot = {
      x: caller.x + Math.cos(angle) * distance,
      y: caller.y + Math.sin(angle) * distance,
    };
    if (bodyFits(spot, def.radius, arena) && !isCrowded(spot, def.radius, enemies)) at = spot;
  }
  at ??= findSpot(def.radius, enemies, context);
  if (!at) return false;
  add(spawner, def, at, enemies, context, { owner: caller.id, threat: context.threat });
  return true;
}

function add(
  spawner: Spawner,
  def: EnemyDef,
  at: Point,
  enemies: Enemy[],
  context: EnemyContext,
  extras: EnemyExtras,
): void {
  const { target, rng, settings } = context;
  const make = (spot: Point, more: EnemyExtras): Enemy => {
    const facing = Math.atan2(target.y - spot.y, target.x - spot.x);
    const enemy = createEnemy(spawner.nextId, def, spot, facing, rng, more);
    enemies.push(enemy);
    spawner.nextId += 1;
    return enemy;
  };
  if (def.pair) {
    const pair = createPair(spawner.nextId);
    const first = make(at, { ...extras, pair });
    const beside = placeBeside(at, def.radius, context);
    const second = make(beside, { ...extras, pair, owner: first.id });
    for (const one of [first, second]) dueIn(one, settings.bossGraceMs);
    return;
  }
  const enemy = make(at, extras);
  // Idle counts up to its first attack, so a boss starts below nought to wait that bit longer.
  if (def.rank === 'boss') enemy.idle -= Math.ceil(stepsIn(settings.bossGraceMs));
}

function defOf(id: string, { content }: EnemyContext): EnemyDef {
  const def = content.enemies.get(id);
  // parseContent refuses fights and summons that name a missing enemy.
  if (!def) throw new Error(`no "${id}" enemy`);
  return def;
}

/**
 * The traits an enemy comes with: the one named, or one of those that suit
 * it, and where elites have two, a second that suits it too and may go with
 * the first. None for a plain one.
 */
function traitsFor(
  def: EnemyDef,
  elite: string | undefined,
  { content, rng, eliteTraits }: EnemyContext,
): TraitDef[] {
  if (elite === undefined) return [];
  const suited = traitsThatSuit(content, def);
  const named = content.elites.get(elite);
  if (elite !== 'any' && !named) return [];
  const first = named ?? (suited.length > 0 ? suited[rng.int(0, suited.length - 1)] : undefined);
  if (!first) return [];
  if (eliteTraits < 2) return [first];
  const others = suited.filter((trait) => mayPair(first, trait));
  return others.length > 0 ? [first, others[rng.int(0, others.length - 1)]] : [first];
}

const isCrowded = (spot: Point, radius: number, enemies: readonly Enemy[]): boolean =>
  enemies.some(
    (enemy) => Math.hypot(enemy.x - spot.x, enemy.y - spot.y) < enemy.def.radius + radius,
  );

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
    if (isCrowded(spot, radius, enemies)) continue;
    const distance = Math.hypot(spot.x - target.x, spot.y - target.y);
    if (distance >= settings.spawnDistance) return spot;
    if (distance > bestDistance) {
      best = spot;
      bestDistance = distance;
    }
  }
  return best;
}
