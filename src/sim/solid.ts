import type { Arena } from './arena';
import type { BulletStore } from './bulletStore';
import { circleTouchesRect } from './collision';

/** What stops a bullet: the room's walls and cover, and for some bullets less than that. */

/**
 * Whether a circle reaches past the floor's edge or into a cover block: the
 * places a bullet cannot be.
 */
export function touchesSolid(x: number, y: number, radius: number, arena: Arena): boolean {
  if (offFloor(x, y, radius, arena)) return true;
  const { cover } = arena;
  for (let i = 0; i < cover.length; i++) {
    if (circleTouchesRect(x, y, radius, cover[i])) return true;
  }
  return false;
}

/** Whether a circle reaches past the floor's edge, into the outer walls. */
export function offFloor(x: number, y: number, radius: number, { floor }: Arena): boolean {
  return (
    x - radius < floor.x ||
    x + radius > floor.x + floor.w ||
    y - radius < floor.y ||
    y + radius > floor.y + floor.h
  );
}

/** Whether something stops bullet i at (x, y): a hollow one only the far side of the walls, a phantom only the walls. */
export function isStopped(
  store: BulletStore,
  i: number,
  x: number,
  y: number,
  arena: Arena,
): boolean {
  const radius = store.radius[i];
  if (store.hollow[i] === 1) {
    const { width, height } = arena;
    return x + radius < 0 || x - radius > width || y + radius < 0 || y - radius > height;
  }
  return store.phantom[i] > 0 ? offFloor(x, y, radius, arena) : touchesSolid(x, y, radius, arena);
}
