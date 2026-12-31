import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import type { Muzzle } from './patterns';
import type { Player } from './player';
import type { ArmSlot, GunSettings } from './weapon';

/** Where each arm is on a mech, and where its shots leave from. */

/** What of a mech says where its arms are: a double of yours has it too. */
export type Bearing = Pick<Player, 'x' | 'y' | 'aim'>;

/** A mech as if it pointed at a place. */
export const turnedTo = ({ x, y }: Bearing, at: Point): Bearing => ({
  ...{ x, y, aim: Math.atan2(at.y - y, at.x - x) },
});

/** How far from the mech's centre the arms are, in each of the slots one may be in. */
export type ArmPlaces = Pick<Tuning['arms'], 'spread' | 'headAhead' | 'backBehind'>;

/**
 * Where an arm's barrel starts: `spread` to the side of the mech's centre,
 * square to its aim, or on its centre line for one in place of the head or on
 * the back. With y pointing down, the left arm is the one on the left when
 * looking along the aim.
 */
export function armMount(player: Bearing, slot: ArmSlot, places: ArmPlaces): Point {
  const side = slot === 'leftArm' ? -places.spread : slot === 'rightArm' ? places.spread : 0;
  const ahead = slot === 'head' ? places.headAhead : slot === 'back' ? -places.backBehind : 0;
  const cos = Math.cos(player.aim);
  const sin = Math.sin(player.aim);
  return { x: player.x - side * sin + ahead * cos, y: player.y + side * cos + ahead * sin };
}

/**
 * Where an arm's shots come from and which way they go. They head from the
 * arm's mount to the aim point. With no aim point, or one closer to the
 * mech's centre than `convergeMin`, they go straight along the aim.
 */
export function armMuzzle(
  player: Bearing,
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

/** Where the end of an arm's barrel is as it fires at `angle`, for what leaves it beside its own shots. */
export function barrelEnd(
  mech: Bearing,
  slot: ArmSlot,
  { barrelLength }: Pick<GunSettings, 'barrelLength'>,
  angle: number,
  places: ArmPlaces,
): Point {
  const { x, y } = armMount(mech, slot, places);
  return { x: x + Math.cos(angle) * barrelLength, y: y + Math.sin(angle) * barrelLength };
}

/** Where an arm that aims itself shoots from, straight at what it has found. With nothing, as any other arm. */
export function autoMuzzle(
  player: Bearing,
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

/** The same volley, faced the other way and aimed at the other side of the mech, for legs that fire both ways. */
export const behindOf = (muzzle: Muzzle, { x, y }: Point): Muzzle => ({
  ...muzzle,
  facing: muzzle.facing + Math.PI,
  target: muzzle.target && { x: 2 * x - muzzle.target.x, y: 2 * y - muzzle.target.y },
});

/** A volley's muzzles: its own, and for an arm that fires behind the mech too, that one after it. */
export const bothWays = (muzzle: Muzzle, mech: Point, gun: GunSettings): readonly Muzzle[] =>
  gun.behind ? [muzzle, behindOf(muzzle, mech)] : [muzzle];
