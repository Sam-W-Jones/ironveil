import type { Point } from '../data/schemas';
import type { Arena } from './arena';
import type { BulletStore } from './bulletStore';
import { isStopped } from './solid';

/**
 * A bullet that bounces (Phase 12: a pattern's `bounces`): it springs off the
 * wall or the cover that would have ended it, so many times in all. What is
 * left of its step is lost. A hollow one is stopped by neither, so it never
 * bounces.
 */

/**
 * Turns bullet i back off what stopped it on its way to `stop`, if it has a
 * bounce left. Returns whether it flies on.
 */
export function bounceOff(store: BulletStore, i: number, stop: Point, arena: Arena): boolean {
  if (store.bounces[i] <= 0 || store.hollow[i] === 1) return false;
  store.bounces[i] -= 1;
  // It is still where it was last clear, so one axis at a time shows which face it met.
  const alongX = isStopped(store, i, stop.x, store.y[i], arena);
  const alongY = isStopped(store, i, store.x[i], stop.y, arena);
  // In a corner both, and past the tip of one neither: it goes back the way it came.
  if (alongX || !alongY) store.vx[i] = -store.vx[i];
  if (alongY || !alongX) store.vy[i] = -store.vy[i];
  return true;
}
