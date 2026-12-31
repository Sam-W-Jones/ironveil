import type { MaulDef } from '../data/meleeSchemas';
import type { Point } from '../data/schemas';
import { noteBlow } from './blows';
import type { MechStats } from './build';
import { doublesOf } from './doubles';
import { isTarget } from './enemy';
import { shoveEnemy } from './enemyShove';
import { freezeOver } from './frost';
import { hitScale } from './hitScale';
import { guardOnce, meleeHit } from './meleeHit';
import { turnedTo, type Bearing } from './mounts';
import { hurtId } from './pair';
import { clearBullets } from './pulse';
import { clearRun, isClear } from './sight';
import type { GearSlot } from './slots';
import { stepsIn } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A maul (plan, Phase 12: the Shock maul). The trigger raises it, and it comes
 * down a moment later where you point then, close by. The ring where it lands
 * clears enemy bullets, hurts what is in it, throws it outward and staggers it.
 */
export interface Maul {
  /** Steps since the trigger raised it. Null while it rests. */
  raised: number | null;
  /** Where it would come down now, while it is raised. */
  x: number;
  y: number;
  /** A second ring on its way, and the steps until it is there. */
  again: { readonly x: number; readonly y: number; left: number } | null;
}

export const createMaul = (): Maul => ({ raised: null, x: 0, y: 0, again: null });

export function dropMaul(maul: Maul): void {
  maul.raised = null;
  maul.again = null;
}

/** How far through its fall it is, from 0 to 1, or null while it rests. */
export const maulShare = ({ raised }: Maul, { fallMs }: MaulDef): number | null =>
  raised === null ? null : Math.min(1, raised / Math.max(1, stepsIn(fallMs)));

/** The mark it lands on has no size of its own, but must be clear of a wall. */
const MARK = 4;

/** Where it would come down now: where you point, as near as its reach and the walls allow. */
export function maulSpot(
  { player, arena }: World,
  def: MaulDef,
  aimAt: Point | null,
  from: Bearing = player,
): Point {
  const { x, y, aim } = from;
  const wanted = aimAt ? Math.hypot(aimAt.x - x, aimAt.y - y) : def.range;
  const far = clearRun(from, aim, MARK, Math.min(def.range, wanted), arena);
  return { x: x + Math.cos(aim) * far, y: y + Math.sin(aim) * far };
}

/** Runs the maul on one arm for one step. */
export function stepMaul(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: MaulDef,
  aimAt: Point | null,
  stats: MechStats,
): void {
  const { maul } = world.player.weapon.guns[slot];
  if (maul.again) {
    maul.again.left -= 1;
    if (maul.again.left <= 0) {
      const { x, y } = maul.again;
      maul.again = null;
      if (def.again) ring(world, arm, def, { x, y }, def.again.radius, def.again.damage, stats);
    }
  }
  if (maul.raised === null) return;
  maul.raised += 1;
  // One that a head has strike by itself comes down on what it goes for, and not ahead of you.
  const ways = (mech: Bearing): Bearing => (arm.auto && aimAt ? turnedTo(mech, aimAt) : mech);
  Object.assign(maul, maulSpot(world, def, aimAt, ways(world.player)));
  if (maul.raised < stepsIn(def.fallMs)) return;
  maul.raised = null;
  bringDown(world, slot, arm, def, { x: maul.x, y: maul.y }, stats);
  // A mech of yours across the room strikes where it can reach, once and for no guard.
  for (const { double, does } of doublesOf(world, stats)) {
    const at = maulSpot(world, def, aimAt, ways(double));
    ring(world, arm, def, at, def.radius, def.damage * does, stats, false);
  }
}

/** It lands. */
export function bringDown(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: MaulDef,
  at: Point,
  stats: MechStats,
): void {
  const { maul } = world.player.weapon.guns[slot];
  world.tally.maulLandings += 1;
  ring(world, arm, def, at, def.radius, def.damage, stats);
  if (def.again) maul.again = { x: at.x, y: at.y, left: Math.ceil(stepsIn(def.again.afterMs)) };
}

function ring(
  world: World,
  arm: GunSettings,
  def: MaulDef,
  at: Point,
  radius: number,
  damage: number,
  stats: MechStats,
  yours = true,
): void {
  const { enemies, enemyBullets, arena, tuning } = world;
  noteBlow(world, 'ring', at, radius);
  // An offline one only thumps.
  if (arm.guards) clearBullets(enemyBullets, at.x, at.y, radius);
  const struck = new Set<number>();
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies) || struck.has(hurtId(enemy))) continue;
    if (Math.hypot(enemy.x - at.x, enemy.y - at.y) >= radius + enemy.def.radius) continue;
    if (!isClear(at, enemy, 0, arena)) continue;
    struck.add(hurtId(enemy));
    // It comes from above, so no plate stops it.
    const { staggers, frail } = def;
    const guard = yours ? guardOnce(struck.size === 1) : { guard: null };
    const extras = { staggers, frail, ...guard };
    meleeHit(world, arm, enemy, damage, null, stats, extras);
    if (def.frost && arm.guards) freezeOver(world, enemy, def.frost, hitScale(world.player, stats));
    shoveEnemy(enemy, Math.atan2(enemy.y - at.y, enemy.x - at.x), def.shove);
  }
}
