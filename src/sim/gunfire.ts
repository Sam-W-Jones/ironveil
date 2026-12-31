import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { fireDoubles, type Double } from './doubles';
import { droneMount } from './drones';
import { addEcho } from './echoes';
import type { Enemy } from './enemies';
import { patternOf } from './everyNth';
import { kickBack } from './kick';
import { armMount, armMuzzle, autoMuzzle, bothWays } from './mounts';
import { joinOrbit } from './orbits';
import { paintShots } from './paint';
import { fireVolley, singleShot, startPattern, stepEmitter, type Muzzle } from './patterns';
import type { Sky } from './shells';
import { nearestInSight } from './sight';
import { shotDamage, type ArmSlot, type Gun, type GunSettings } from './weapon';
import type { World } from './world';

/** One gun's shots in a step, and all that comes of them: see arms.ts, which runs every arm. */

/** Three of its volleys in a row, as a snap of the heat gives each arm once: no closer than they can be told apart. */
const tripled = (pattern: PatternDef, gapMs: number): PatternDef => ({
  ...pattern,
  volleys: pattern.volleys * 3,
  volleyIntervalMs: Math.max(pattern.volleyIntervalMs, gapMs),
});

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
  /** How hard the mech hits now: see hitScale.ts. */
  readonly hard: number;
}

/**
 * One gun's step: starts its pattern if a shot is due, and fires what is due.
 * Each volley leaves from its own barrel first, then behind you with legs that
 * fire both ways, then from the second drone of a pair, and last from each
 * mech of yours across the room: in that order, since chance is drawn from as
 * they go. An echo is noted of the first alone. Returns how many volleys
 * fired, not counting those behind you and the doubles'.
 */
export function fireGun(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  order: Order,
  stats: MechStats,
): number {
  const { player, playerBullets, arena, rng, shells, tuning } = world;
  const { charge, aimAt, target } = order;
  const gun = player.weapon.guns[slot];
  const { arms, drones } = tuning;
  const mount = droneMount(player, slot, settings, 0, arms, drones);
  const muzzle = settings.auto
    ? autoMuzzle(player, slot, target, settings, arms, mount)
    : armMuzzle(player, slot, aimAt, settings, arms);
  if (settings.paint) {
    const shot = shotOf(world, gun, settings, stats.homing, 0);
    return paintShots(world, slot, settings.paint, order, muzzle, shot, stats);
  }
  if (charge > 0) {
    const { triple } = player.frame;
    const own = shotOf(world, gun, settings, stats.homing, charge);
    const shot = triple[slot] ? tripled(own, stats.quirks.snap?.gapMs ?? 0) : own;
    triple[slot] = false;
    const damage = shotDamage(settings, shot.damage, charge);
    startPattern(gun.emitter, shot, damage, order.hard);
    kickBack(world, muzzle.facing, (settings.kick ?? 0) * charge);
  }
  const sky: Sky = { shells, side: 'player' };
  const { pattern, fired: first, damage, hard } = gun.emitter;
  let newest = playerBullets.count;
  const count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
  if (!pattern || count === 0) return count;
  gun.shotAngle = muzzle.facing;
  const circle = (who: number, from: number): void => {
    if (settings.orbit) joinOrbit(world, settings.orbit, who, from, aimAt);
  };
  circle(0, newest);
  const more = bothWays(muzzle, player, settings).slice(1);
  const pair = settings.auto && settings.auto.count > 1;
  // The second drone of a pair fires its own volley, at a target of its own.
  const other = pair ? (targetOf(world, slot, settings, 1, target) ?? target) : null;
  if (pair) {
    const there = droneMount(player, slot, settings, 1, arms, drones);
    const second = autoMuzzle(player, slot, other, settings, arms, there);
    more.push(...bothWays(second, player, settings));
  }
  const from = (double: Double): readonly Muzzle[] => {
    if (!settings.auto) {
      return bothWays(armMuzzle(double, slot, aimAt, settings, arms), double, settings);
    }
    // It has no drones of its own in the air, so theirs leave its arm.
    const at = armMount(double, slot, arms);
    return (pair ? [target, other] : [target]).flatMap((each) =>
      bothWays(autoMuzzle(double, slot, each, settings, arms, at), double, settings),
    );
  };
  for (let volley = first; volley < first + count; volley++) {
    newest = playerBullets.count;
    for (const each of more) {
      fireVolley(pattern, volley, damage, { ...each, hard }, playerBullets, arena, rng, sky);
    }
    circle(0, newest);
    const shot = { pattern, volley, damage, hard };
    fireDoubles(world, stats, shot, from, circle);
    if (settings.echoMs === undefined) continue;
    addEcho(world.echoes, { slot, pattern, volley, damage }, { ...muzzle, hard }, settings.echoMs);
  }
  return pair ? count * 2 : count;
}
