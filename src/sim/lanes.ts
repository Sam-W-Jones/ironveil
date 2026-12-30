import type { ChargeDef } from '../data/schemas';
import { noCrates, type Arena } from './arena';
import { bodyFits } from './body';
import { offFloor } from './bullets';
import type { Enemy } from './enemy';
import type { Rng } from './rng';
import { clearRun } from './sight';

/** The lane a charge goes down: how long it is, which way it swerves, and what is at its end. */

/** How far past a stopped body to look for what stopped it. */
const TOUCH = 6;

/**
 * How far a charge would go: until its body meets a wall or cover, but not
 * a crate, which it breaks. A flier crosses cover, but not walls. One that
 * crosses to a place stops there.
 */
export function laneOf(
  enemy: Enemy,
  { distance }: Pick<ChargeDef, 'distance'>,
  angle: number,
  arena: Arena,
): number {
  const { flies, radius } = enemy.def;
  return clearRun(
    enemy,
    angle,
    radius,
    enemy.goal ?? distance,
    flies ? { ...arena, cover: [] } : noCrates(arena),
  );
}

/** How much of its way a charge leaves bullets along. Two that cross meet halfway, and each leaves its own half of the line. */
export const trailOf = ({ goal }: Enemy): number => (goal === null ? Infinity : goal / 2);

/** How far off the straight line to you a charge goes: to one side at random, or to the other when that one is walled off. */
export function swerveOf(enemy: Enemy, attack: ChargeDef, arena: Arena, rng: Rng): number {
  if (attack.swerveDeg <= 0) return 0;
  const swerve = ((attack.swerveDeg * Math.PI) / 180) * (rng.next() < 0.5 ? -1 : 1);
  const run = laneOf(enemy, attack, enemy.facing + swerve, arena);
  const other = laneOf(enemy, attack, enemy.facing - swerve, arena);
  return run < attack.distance / 2 && other > run ? -swerve : swerve;
}

/** What stops a charge where its body is now: a wall of the room, cover, or null for neither. */
export function stopOf(
  { x, y, def }: Enemy,
  dirX: number,
  dirY: number,
  arena: Arena,
): 'wall' | 'cover' | null {
  const ahead = { x: x + dirX * TOUCH, y: y + dirY * TOUCH };
  if (offFloor(ahead.x, ahead.y, def.radius, arena)) return 'wall';
  return bodyFits(ahead, def.radius, noCrates(arena)) ? null : 'cover';
}
