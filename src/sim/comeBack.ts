import type { BulletStore } from './bulletStore';

/**
 * A bullet that comes back (Phase 12: a pattern's `returns`): where its range
 * ends, or a wall or cover stops it, it turns round once and flies the same
 * way back, with its whole range again. The end of its life still ends it. One
 * with a range below 0 does so only if it has hit nothing.
 */

/** Turns bullet i round, if it has not been round yet. Returns whether it flies on. */
export function comeBack(store: BulletStore, i: number): boolean {
  const range = store.returns[i];
  if (range === 0 || (range < 0 && store.hits[i] > 0)) return false;
  store.range[i] = Math.abs(range);
  store.returns[i] = 0;
  store.vx[i] = -store.vx[i];
  store.vy[i] = -store.vy[i];
  return true;
}
