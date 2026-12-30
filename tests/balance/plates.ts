import type { Point } from '../../src/data/schemas';
import type { Enemy } from '../../src/sim/enemies';
import { plateOf } from '../../src/sim/enemy';

/** Where an enemy's plate faces, and what it hides: shared by the run bot and the pilot. */

/** How far round from an enemy's front a point is: 0 dead ahead, 1 behind it. */
export function offFront({ x, y, facing }: Enemy, at: Point): number {
  const off = Math.atan2(at.y - y, at.x - x) - facing;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) / Math.PI;
}

/** Whether a shot from here would meet an enemy's plate. */
export const isPlated = (enemy: Enemy, from: Point): boolean => {
  const plate = plateOf(enemy);
  return plate !== undefined && offFront(enemy, from) < plate.arcDeg / 360;
};

/** Whether another enemy's plate is between it and the one it would shoot. */
export const isScreened = (target: Enemy, from: Point, enemies: readonly Enemy[]): boolean =>
  enemies.some((other) => {
    if (other === target || !isPlated(other, from)) return false;
    const x = target.x - from.x;
    const y = target.y - from.y;
    const length = Math.max(1, Math.hypot(x, y));
    const along = ((other.x - from.x) * x + (other.y - from.y) * y) / length;
    const aside = Math.abs((other.x - from.x) * y - (other.y - from.y) * x) / length;
    return along > 0 && along < length && aside < other.def.radius;
  });
