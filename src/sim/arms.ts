import type { Tuning } from '../config/tuning';
import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { addEcho } from './echoes';
import { patternOf } from './everyNth';
import type { Enemy } from './enemies';
import { droneMount, flyDrones } from './drones';
import { kickBack } from './kick';
import { armMount, type ArmPlaces } from './mounts';
import { dashNow } from './onDash';
import { paintShots } from './paint';
import { fireVolley, singleShot, startPattern, stepEmitter, type Muzzle } from './patterns';
import { startMelee } from './melee';
import type { Player } from './player';
import type { Sky } from './shells';
import { nearestInSight } from './sight';
import { perSlot } from './slots';
import { startSweep } from './sweep';
import {
  ARM_SLOTS,
  pullTriggers,
  shotDamage,
  type ArmSlot,
  type Gun,
  type GunSettings,
} from './weapon';
import type { World } from './world';

/**
 * The arms (plan, Phase 2): all fire from the left button, each from its own
 * place on the mech, through the one pattern runner. Each arm's shots head for
 * the aim point, so the streams meet where you point.
 */

export { armMount, type ArmPlaces };

/**
 * Where an arm's shots come from and which way they go. They head from the
 * arm's mount to the aim point. With no aim point, or one closer to the
 * mech's centre than `convergeMin`, they go straight along the aim.
 */
export function armMuzzle(
  player: Player,
  slot: ArmSlot,
  aimAt: Point | null,
  gun: GunSettings,
  arms: Tuning['arms'],
  mount: Point = armMount(player, slot, arms),
): Muzzle {
  const far =
    aimAt !== null && Math.hypot(aimAt.x - player.x, aimAt.y - player.y) >= arms.convergeMin;
  const facing = far ? Math.atan2(aimAt.y - mount.y, aimAt.x - mount.x) : player.aim;
  return { x: mount.x, y: mount.y, facing, reach: gun.barrelLength, target: aimAt };
}

/** Where an arm that aims itself shoots from, straight at what it has found. With nothing, as any other arm. */
function autoMuzzle(
  player: Player,
  slot: ArmSlot,
  target: Point | null,
  gun: GunSettings,
  arms: Tuning['arms'],
  mount: Point,
): Muzzle {
  const muzzle = armMuzzle(player, slot, target, gun, arms, mount);
  if (!target) return muzzle;
  return { ...muzzle, facing: Math.atan2(target.y - muzzle.y, target.x - muzzle.x) };
}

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
function targetOf(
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

/**
 * Runs every arm for one step: fires a shot from each arm whose trigger
 * allows it, a charged one with its charge's damage, and every volley due
 * from any arm's pattern, from the tip of that arm's barrel. A blade
 * begins its sweep instead, and the other melee arms what they do: see melee.ts. An arm with an echo notes each volley to be fired
 * again. Returns how many volleys and sweeps there were.
 */
export function fireArms(
  world: World,
  trigger: boolean,
  aimAt: Point | null,
  stats: MechStats,
  perArm?: Record<ArmSlot, number>,
): number {
  const { player } = world;
  const { weapon } = player;
  flyDrones(world, aimAt, stats);
  const targets = perSlot((slot) => targetOf(world, slot, stats.guns[slot]));
  const found = perSlot((slot) => targets[slot] !== null);
  const dash = dashNow(player.dash, stats.dash);
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat, found, dash);
  let fired = 0;
  for (const slot of ARM_SLOTS) {
    const settings = stats.guns[slot];
    const gun = weapon.guns[slot];
    // An arm emptied part way through a pattern stops firing it, as does one
    // whose gun has been changed for a blade or a shield.
    if (settings?.patternId === undefined) gun.emitter.pattern = null;
    if (!settings) continue;
    let count = 0;
    if (settings.sweep) {
      if (shots[slot] === 0) continue;
      startSweep(gun.sweep, player.aim);
      gun.shotAngle = player.aim;
      kickBack(world, player.aim, settings.kick ?? 0);
      world.tally.sweeps += 1;
      count = 1;
    } else if (shots[slot] > 0 && startMelee(world, settings, gun, player.aim, shots[slot])) {
      gun.shotAngle = player.aim;
      kickBack(world, player.aim, (settings.kick ?? 0) * shots[slot]);
      count = 1;
    } else if (settings.patternId !== undefined) {
      count = fireGun(world, slot, settings, shots[slot], trigger, aimAt, targets[slot], stats);
    }
    if (count === 0) continue;
    gun.sinceShot = 0;
    fired += count;
    if (perArm) perArm[slot] += count;
  }
  return fired;
}

/** One gun's step: starts its pattern if a shot is due, and fires what is due. Returns how many volleys fired. */
function fireGun(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  charge: number,
  trigger: boolean,
  aimAt: Point | null,
  target: Enemy | null,
  stats: MechStats,
): number {
  const { player, playerBullets, arena, rng, shells, tuning } = world;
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
    startPattern(gun.emitter, shot, shotDamage(settings, shot.damage, charge));
    kickBack(world, muzzle.facing, (settings.kick ?? 0) * charge);
  }
  const sky: Sky = { shells, side: 'player' };
  const { pattern, fired: first, damage } = gun.emitter;
  const count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
  if (count > 0) gun.shotAngle = muzzle.facing;
  if (pattern && settings.echoMs !== undefined) {
    for (let volley = first; volley < first + count; volley++) {
      addEcho(world.echoes, { slot, pattern, volley, damage }, muzzle, settings.echoMs);
    }
  }
  if (count === 0 || !settings.auto || settings.auto.count < 2 || !pattern) return count;
  // The second drone of a pair fires its own volley, at a target of its own.
  const second = targetOf(world, slot, settings, 1, target);
  const own = second ?? target;
  const there = droneMount(player, slot, settings, 1, arms, drones);
  const aimed = autoMuzzle(player, slot, own, settings, arms, there);
  fireVolley(pattern, first, damage, aimed, playerBullets, arena, rng, sky);
  return count + 1;
}
