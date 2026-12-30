import type { Tuning } from '../config/tuning';
import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { addEcho } from './echoes';
import type { Enemy } from './enemies';
import { singleShot, startPattern, stepEmitter, type Muzzle } from './patterns';
import type { Player } from './player';
import type { Sky } from './shells';
import { nearestInSight } from './sight';
import { startSweep } from './sweep';
import {
  ARM_SLOTS,
  pullTriggers,
  shotDamage,
  type ArmSlot,
  type GunSettings,
  type PerArm,
} from './weapon';
import type { World } from './world';

/**
 * The arms (plan, Phase 2): both fire from the left button, each from its
 * own side of the mech, through the one pattern runner. Each arm's shots
 * head for the aim point, so the two streams meet where you point.
 */

/** Which side of the mech's centre line each arm sits on, looking along the aim: -1 is left. */
export const ARM_SIDE: PerArm<number> = { leftArm: -1, rightArm: 1 };

/**
 * Where an arm's barrel starts: `spread` to the side of the mech's centre,
 * square to its aim. With y pointing down, the left arm is the one on the
 * left when looking along the aim.
 */
export function armMount(player: Player, slot: ArmSlot, spread: number): Point {
  const side = ARM_SIDE[slot] * spread;
  return {
    x: player.x - side * Math.sin(player.aim),
    y: player.y + side * Math.cos(player.aim),
  };
}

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
): Muzzle {
  const mount = armMount(player, slot, arms.spread);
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
): Muzzle {
  const muzzle = armMuzzle(player, slot, target, gun, arms);
  if (!target) return muzzle;
  return { ...muzzle, facing: Math.atan2(target.y - muzzle.y, target.x - muzzle.x) };
}

/** The pattern an arm's shot fires: cut down for an offline arm, and homing by as much as the tracker adds. */
function shotOf({ content }: World, gun: GunSettings, homing: number): PatternDef {
  const pattern = content.patterns.get(gun.patternId ?? '');
  // parseContent refuses a gun whose pattern does not exist.
  if (!pattern) throw new Error(`no "${gun.patternId}" pattern`);
  const shot = gun.single ? singleShot(pattern) : pattern;
  return homing > 0 && !shot.lob ? { ...shot, homing: shot.homing + homing } : shot;
}

/** What an arm that aims itself shoots at: the nearest enemy in its range with a clear line. Null for any other arm. */
function targetOf(world: World, slot: ArmSlot, gun: GunSettings | null): Enemy | null {
  if (!gun?.auto || isDown(world.player.armour)) return null;
  const { player, enemies, arena, content, tuning } = world;
  const from = armMount(player, slot, tuning.arms.spread);
  const width = content.patterns.get(gun.patternId ?? '')?.bulletRadius ?? 0;
  return nearestInSight(enemies, from, gun.auto.range, width, arena, tuning.enemies);
}

/**
 * Runs both arms for one step: fires a shot from each arm whose trigger
 * allows it, a charged one with its charge's damage, and every volley due
 * from either arm's pattern, from the tip of that arm's barrel. A blade
 * begins its sweep instead. An arm with an echo notes each volley to be fired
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
  const targets = {
    leftArm: targetOf(world, 'leftArm', stats.guns.leftArm),
    rightArm: targetOf(world, 'rightArm', stats.guns.rightArm),
  };
  const found = { leftArm: targets.leftArm !== null, rightArm: targets.rightArm !== null };
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat, found);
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
      world.tally.sweeps += 1;
      count = 1;
    } else if (settings.patternId !== undefined) {
      const muzzle = settings.auto
        ? autoMuzzle(player, slot, targets[slot], settings, world.tuning.arms)
        : armMuzzle(player, slot, aimAt, settings, world.tuning.arms);
      if (shots[slot] > 0) {
        const shot = shotOf(world, settings, stats.homing);
        startPattern(gun.emitter, shot, shotDamage(settings, shot.damage, shots[slot]));
      }
      const { playerBullets, arena, rng, shells } = world;
      const sky: Sky = { shells, side: 'player' };
      const { pattern, fired: first, damage } = gun.emitter;
      count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
      if (count > 0) gun.shotAngle = muzzle.facing;
      if (pattern && settings.echoMs !== undefined) {
        for (let volley = first; volley < first + count; volley++) {
          addEcho(world.echoes, { slot, pattern, volley, damage }, muzzle, settings.echoMs);
        }
      }
    }
    if (count === 0) continue;
    gun.sinceShot = 0;
    fired += count;
    if (perArm) perArm[slot] += count;
  }
  return fired;
}
