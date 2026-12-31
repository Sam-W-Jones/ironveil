import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { fireDoubles, type Double } from './doubles';
import { droneMount } from './drones';
import { addEcho } from './echoes';
import type { Enemy } from './enemies';
import { patternOf } from './everyNth';
import { hitScale } from './hitScale';
import { kickBack } from './kick';
import { armMount, armMuzzle, autoMuzzle } from './mounts';
import { joinOrbit } from './orbits';
import { paintShots } from './paint';
import { fireVolley, singleShot, startPattern, stepEmitter, type Muzzle } from './patterns';
import type { Sky } from './shells';
import { nearestInSight } from './sight';
import { shotDamage, type ArmSlot, type Gun, type GunSettings } from './weapon';
import type { World } from './world';

/** One gun's shots in a step, and all that comes of them: see arms.ts, which runs every arm. */

/** The pattern an arm's next shot fires: cut down for an offline arm, and homing by as much as the tracker adds. */
function shotOf(
  { content }: World,
  gun: Gun,
  settings: GunSettings,
  homing: number,
  charge: number,
): PatternDef {
  // A full charge may be a shot of its own.
  const id = charge >= 1 && settings.charge?.full ? settings.charge.full : patternOf(gun, settings);
  const pattern = content.patterns.get(id ?? '');
  // parseContent refuses a gun whose pattern does not exist.
  if (!pattern) throw new Error(`no "${id}" pattern`);
  const shot = settings.single ? singleShot(pattern) : pattern;
  return homing > 0 && !shot.lob ? { ...shot, homing: shot.homing + homing } : shot;
}

/** What an arm that aims itself shoots at: the nearest enemy in its range with a clear line. Null for any other arm. */
export function targetOf(
  world: World,
  slot: ArmSlot,
  gun: GunSettings | null,
  k = 0,
  not: Enemy | null = null,
): Enemy | null {
  if (!gun?.auto || isDown(world.player.armour)) return null;
  const { player, enemies, arena, content, tuning } = world;
  const from = droneMount(player, slot, gun, k, tuning.arms, tuning.drones);
  const width = content.patterns.get(gun.patternId ?? '')?.bulletRadius ?? 0;
  const others = not ? enemies.filter((enemy) => enemy !== not) : enemies;
  return nearestInSight(others, from, gun.auto.range, width, arena, tuning.enemies);
}

/** What a gun is asked to do in this step. */
export interface Order {
  /** The charge of the shot that is due, or 0 for none. */
  readonly charge: number;
  /** Whether the trigger is held. */
  readonly trigger: boolean;
  readonly aimAt: Point | null;
  /** What it has found, if it aims itself. */
  readonly target: Enemy | null;
}

/**
 * One gun's step: starts its pattern if a shot is due, and fires what is due.
 * Each volley leaves from its own barrel first, then from the second drone of
 * a pair, and then again from each mech of yours across the room, in that
 * order, since chance is drawn from as they go. An echo is noted of the first
 * alone. Returns how many volleys fired, but for the doubles'.
 */
export function fireGun(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  order: Order,
  stats: MechStats,
): number {
  const { player, playerBullets, arena, rng, shells, tuning } = world;
  const { charge, trigger, aimAt, target } = order;
  const gun = player.weapon.guns[slot];
  const { arms, drones } = tuning;
  const mount = droneMount(player, slot, settings, 0, arms, drones);
  const muzzle = settings.auto
    ? autoMuzzle(player, slot, target, settings, arms, mount)
    : armMuzzle(player, slot, aimAt, settings, arms);
  if (settings.paint) {
    const shot = shotOf(world, gun, settings, stats.homing, 0);
    return paintShots(world, slot, settings.paint, trigger, muzzle, aimAt, shot, stats);
  }
  if (charge > 0) {
    const shot = shotOf(world, gun, settings, stats.homing, charge);
    const damage = shotDamage(settings, shot.damage, charge);
    startPattern(gun.emitter, shot, damage, hitScale(player, stats));
    kickBack(world, muzzle.facing, (settings.kick ?? 0) * charge);
  }
  const sky: Sky = { shells, side: 'player' };
  const { pattern, fired: first, damage, hard } = gun.emitter;
  const newest = playerBullets.count;
  const count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
  if (!pattern || count === 0) return count;
  gun.shotAngle = muzzle.facing;
  const circle = (who: number, from: number): void => {
    if (settings.orbit) joinOrbit(world, settings.orbit, who, from, aimAt);
  };
  circle(0, newest);
  const pair = settings.auto && settings.auto.count > 1;
  // The second drone of a pair fires its own volley, at a target of its own.
  const other = pair ? (targetOf(world, slot, settings, 1, target) ?? target) : null;
  if (pair) {
    const there = droneMount(player, slot, settings, 1, arms, drones);
    const aimed = { ...autoMuzzle(player, slot, other, settings, arms, there), hard };
    fireVolley(pattern, first, damage, aimed, playerBullets, arena, rng, sky);
  }
  const from = (double: Double): Muzzle =>
    settings.auto
      ? autoMuzzle(double, slot, target, settings, arms, armMount(double, slot, arms))
      : armMuzzle(double, slot, aimAt, settings, arms);
  for (let volley = first; volley < first + count; volley++) {
    const shot = { pattern, volley, damage, hard };
    fireDoubles(world, stats, shot, from, circle);
    if (settings.echoMs === undefined) continue;
    addEcho(world.echoes, { slot, pattern, volley, damage }, { ...muzzle, hard }, settings.echoMs);
  }
  return pair ? count + 1 : count;
}
