import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { singleShot, startPattern, stepEmitter, type Muzzle } from './patterns';
import type { Player } from './player';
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

/**
 * Runs both arms for one step: fires a shot from each arm whose trigger
 * allows it, a charged one with its charge's damage, and every volley due
 * from either arm's pattern, from the tip of that arm's barrel. Returns how
 * many volleys fired.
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
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat);
  let volleys = 0;
  for (const slot of ARM_SLOTS) {
    const settings = stats.guns[slot];
    const { emitter } = weapon.guns[slot];
    if (shots[slot] > 0 && settings) {
      const pattern = world.content.patterns.get(settings.patternId);
      // parseContent refuses an arm whose pattern does not exist.
      if (!pattern) throw new Error(`no "${settings.patternId}" pattern`);
      const shot = settings.single ? singleShot(pattern) : pattern;
      startPattern(emitter, shot, shotDamage(settings, pattern.damage, shots[slot]));
    }
    // An arm emptied part way through a pattern stops firing it.
    if (!settings) {
      emitter.pattern = null;
      continue;
    }
    const muzzle = armMuzzle(player, slot, aimAt, settings, world.tuning.arms);
    const fired = stepEmitter(emitter, muzzle, world.playerBullets, world.arena, world.rng);
    volleys += fired;
    if (perArm) perArm[slot] += fired;
  }
  return volleys;
}
