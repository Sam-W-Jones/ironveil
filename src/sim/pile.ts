import type { PileDef } from '../data/meleeSchemas';
import { noteBlow } from './blows';
import type { MechStats } from './build';
import type { Point } from '../data/schemas';
import { doublesOf } from './doubles';
import { isTarget, type Enemy } from './enemy';
import { throwEnemy } from './enemyShove';
import { flare } from './gear';
import { hitScale } from './hitScale';
import { guardOnce, meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { isClear } from './sight';
import { GEAR_SLOTS, type GearSlot } from './slots';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A pile driver (plan, Phase 12): it strikes the nearest enemy straight in front,
 * very hard, in the step it is asked to, and is drawn back after that until its
 * next blow. What it hits is thrown, and a wall or cover behind that hurts it
 * again: see enemyShove.ts.
 */
export interface Pile {
  /** Steps since the last blow: 0 in the step it falls. Null before the first. */
  age: number | null;
  /** The way it went, in radians. */
  angle: number;
  /** What hits on you have added to the next blow that lands, as a share of one. */
  extra: number;
}

export const createPile = (): Pile => ({ age: null, angle: 0, extra: 0 });

/** It strikes along `angle`. */
export function startPile(pile: Pile, angle: number): void {
  pile.age = 0;
  pile.angle = angle;
}

/** You were hit: some pile drivers take it into their next blow. */
export function weighDown({ player }: World, stats: MechStats): void {
  for (const slot of GEAR_SLOTS) {
    const gun = player.weapon.guns[slot];
    const def = stats.guns[slot]?.pile;
    if (def?.perHit === undefined) continue;
    gun.pile.extra = Math.min(def.mostExtra, gun.pile.extra + def.perHit);
  }
}

/** Runs the pile driver on one arm for one step: the blow, in the step it begins. */
export function stepPile(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: PileDef,
  stats: MechStats,
): void {
  const { player } = world;
  const { pile } = player.weapon.guns[slot];
  if (pile.age !== 0) {
    if (pile.age !== null) pile.age += 1;
    return;
  }
  const { angle, extra } = pile;
  pile.age += 1;
  const force = 1 + extra;
  let struck = drive(world, arm, def, { from: player, angle, force }, 1, stats);
  for (const { double, does } of doublesOf(world, stats)) {
    struck += drive(world, arm, def, { from: double, angle: double.aim, force }, does, stats);
  }
  // A blow at nothing keeps what you have paid for.
  if (struck > 0) pile.extra = 0;
}

/** One blow, from where a mech stands. A double's `does` a share of yours, and gives no guard. Returns how many it struck. */
function drive(
  world: World,
  arm: GunSettings,
  def: PileDef,
  { from, angle, force }: { from: Point; angle: number; force: number },
  does: number,
  stats: MechStats,
): number {
  const damage = Math.max(1, Math.round(def.damage * force)) * does;
  // What it strikes when it lands is part of the same blow.
  const slam = Math.round(def.slamDamage * force) * does * hitScale(world.player, stats);
  const line = inLine(world, def, from, angle);
  const struck = def.through ? line : line.slice(0, 1);
  if (def.hollow) breach(world, from, angle, struck);
  let landed = 0;
  for (const [i, enemy] of struck.entries()) {
    const extras = from === world.player ? guardOnce(i === 0) : { guard: null };
    if (!meleeHit(world, arm, enemy, damage, def.hollow ? null : from, stats, extras)) break;
    landed += 1;
    world.tally.pileHits += 1;
    throwEnemy(enemy, angle, def.throws, slam);
    noteBlow(world, 'pile', enemy, enemy.def.radius, angle);
  }
  return landed;
}

/** Shows a blow that has gone through a wall or cover, as far as the last it struck. */
function breach(world: World, from: Point, angle: number, struck: readonly Enemy[]): void {
  if (struck.every((enemy) => isClear(from, enemy, 0, world.arena))) return;
  const far = Math.max(...struck.map(({ x, y }) => Math.hypot(x - from.x, y - from.y)));
  flare(world, 'breach', from, far, angle);
}

/** What stands in its line and in the clear, or for a blow nothing stops only in its line, the nearest first. */
function inLine(
  { enemies, arena, tuning }: World,
  def: PileDef,
  from: Point,
  angle: number,
): Enemy[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const found: { enemy: Enemy; at: number }[] = [];
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    const dx = enemy.x - from.x;
    const dy = enemy.y - from.y;
    const along = dx * cos + dy * sin;
    const { radius } = enemy.def;
    if (along < 0 || Math.abs(dy * cos - dx * sin) >= def.width / 2 + radius) continue;
    if (along - radius >= def.reach) continue;
    if (!def.hollow && !isClear(from, enemy, 0, arena)) continue;
    found.push({ enemy, at: along - radius });
  }
  found.sort((a, b) => a.at - b.at || a.enemy.id - b.enemy.id);
  const known = new Set<number>();
  // The two of a pair are one.
  return found
    .map(({ enemy }) => enemy)
    .filter((enemy) => !known.has(hurtId(enemy)) && known.add(hurtId(enemy)));
}
