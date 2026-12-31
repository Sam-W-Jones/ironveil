import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import type { Player } from './player';
import type { ArmSlot } from './weapon';

/** How far from the mech's centre the arms are, in each of the slots one may be in. */
export type ArmPlaces = Pick<Tuning['arms'], 'spread' | 'headAhead' | 'backBehind'>;

/**
 * Where an arm's barrel starts: `spread` to the side of the mech's centre,
 * square to its aim, or on its centre line for one in place of the head or on
 * the back. With y pointing down, the left arm is the one on the left when
 * looking along the aim.
 */
export function armMount(player: Player, slot: ArmSlot, places: ArmPlaces): Point {
  const side = slot === 'leftArm' ? -places.spread : slot === 'rightArm' ? places.spread : 0;
  const ahead = slot === 'head' ? places.headAhead : slot === 'back' ? -places.backBehind : 0;
  const cos = Math.cos(player.aim);
  const sin = Math.sin(player.aim);
  return { x: player.x - side * sin + ahead * cos, y: player.y + side * cos + ahead * sin };
}
