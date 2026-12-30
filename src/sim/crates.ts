import type { Point, Rect } from '../data/schemas';
import { buildArena, withoutCrate, type Arena } from './arena';
import { takeMuzzleStops } from './bullets';
import { circleTouchesRect, overlaps } from './collision';
import type { World } from './world';

/**
 * Crates (plan, Phase 9): cover that gives way. A crate is solid until it has
 * taken enough damage from either side's shots, or a shell or a charge breaks
 * it at once. What was behind it is open from then on, and stays so when you
 * come back to the room. Nothing drops from one, and nothing counts it.
 */

/** One crate of the room you are in. A broken one is kept, for the stage to show it coming apart. */
export interface Crate {
  /** Its place in the room's data, by which a run remembers it. */
  readonly index: number;
  /** While it stands, the very block that is in the arena. */
  readonly rect: Rect;
  damage: number;
  /** Steps since something last hit it, or null before anything has. */
  sinceHit: number | null;
  /** Steps since it broke, or null while it stands. One that was broken when you came in is not in the list. */
  sinceBroken: number | null;
}

/** What a run remembers of a crate that has been hurt: kept in the room's state, so a save holds it. */
export interface CrateMemory {
  /** Its place in the room's data. */
  readonly index: number;
  damage: number;
  broken: boolean;
}

/** The crates that stand in a room just laid out, with the damage a run remembers for them. */
export function cratesOf(arena: Arena, memory: readonly CrateMemory[]): Crate[] {
  const broken = brokenOf(memory);
  const standing = arena.crates.length + broken.length;
  const indices = Array.from({ length: standing }, (_, i) => i).filter((i) => !broken.includes(i));
  return arena.crates.map((rect, i) => ({
    index: indices[i],
    rect,
    damage: memory.find(({ index }) => index === indices[i])?.damage ?? 0,
    sinceHit: null,
    sinceBroken: null,
  }));
}

/** Which of them are broken, by their place in the room's data. */
export const brokenOf = (memory: readonly CrateMemory[]): number[] =>
  memory.filter(({ broken }) => broken).map(({ index }) => index);

/** What the run remembers of the room it is in. The sandbox keeps nothing, so its crates return. */
export const memoryOf = ({ run }: World): CrateMemory[] | null =>
  run ? run.rooms[run.roomId].crates : null;

/** The room's arena and crates, made from its data and what the run remembers. */
export function layOut(world: World): void {
  const memory = memoryOf(world) ?? [];
  world.arena = buildArena(world.room, brokenOf(memory));
  world.crates = cratesOf(world.arena, memory);
}

/** Whether a crate has broken, even if the arena has not caught up with it yet. */
export const isBroken = ({ sinceBroken }: Crate): boolean => sinceBroken !== null;

/**
 * Hurts the crate that a shot stopped at (x, y), by `amount`: the first one
 * it touches, if it touched two.
 */
export function hurtCrate(
  world: World,
  x: number,
  y: number,
  radius: number,
  amount: number,
): void {
  for (const crate of world.crates) {
    if (isBroken(crate) || !circleTouchesRect(x, y, radius, crate.rect)) continue;
    const { health } = world.tuning.crates;
    crate.damage = Math.min(health, crate.damage + Math.max(0, amount));
    crate.sinceHit = 0;
    if (crate.damage >= health) crate.sinceBroken = 0;
    else world.tally.crateHits += 1;
    return;
  }
}

/** Breaks every crate a landing shell's circle reaches. */
export function smashNear(crates: readonly Crate[], x: number, y: number, radius: number): void {
  for (const crate of crates) {
    if (!isBroken(crate) && circleTouchesRect(x, y, radius, crate.rect)) crate.sinceBroken = 0;
  }
}

/** Breaks every crate a charging body is in: it has to overlap, not only touch. */
export function smashUnder(crates: readonly Crate[], body: Point, radius: number): void {
  for (const crate of crates) {
    if (!isBroken(crate) && overlaps(body, radius, crate.rect)) crate.sinceBroken = 0;
  }
}

/**
 * Lets the arena and the run catch up with what has been marked broken, and
 * the run with each crate's damage. Called after whatever may break one, so
 * that everything after it in the same step meets the open way.
 */
export function settleCrates(world: World): void {
  // What was fired against a crate from close by, before it could fly.
  const { playerBullets, enemyBullets, tuning } = world;
  for (const { x, y, radius, damage } of takeMuzzleStops(playerBullets)) {
    hurtCrate(world, x, y, radius, damage);
  }
  for (const { x, y, radius, damage } of takeMuzzleStops(enemyBullets)) {
    hurtCrate(world, x, y, radius, damage * tuning.crates.pipDamage);
  }
  const memory = memoryOf(world);
  for (const crate of world.crates) {
    if (isBroken(crate) && world.arena.crates.includes(crate.rect)) {
      crate.damage = world.tuning.crates.health;
      world.arena = withoutCrate(world.arena, crate.rect);
      world.tally.crateBreaks += 1;
    }
    if (!memory || (crate.damage === 0 && !isBroken(crate))) continue;
    let entry = memory.find(({ index }) => index === crate.index);
    if (!entry) {
      entry = { index: crate.index, damage: 0, broken: false };
      memory.push(entry);
    }
    entry.damage = crate.damage;
    entry.broken = isBroken(crate);
  }
}

/** Ages what the stage shows of them, at the end of a step. */
export function ageCrates({ crates }: World): void {
  for (const crate of crates) {
    if (crate.sinceHit !== null) crate.sinceHit += 1;
    if (crate.sinceBroken !== null) crate.sinceBroken += 1;
  }
}
