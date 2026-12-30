import type { BulletStore } from './bulletStore';

/**
 * A bullet that comes back (Phase 12: a pattern's `returns`): where its range
 * ends, or a wall or cover stops it, it turns round once and flies the same
 * way back, with its whole range again. The end of its life still ends it.
 */

/** Turns bullet i round, if it has not been round yet. Returns whether it flies on. */
export function comeBack(store: BulletStore, i: number): boolean {
  if (store.returns[i] <= 0) return false;
  store.range[i] = store.returns[i];
  store.returns[i] = 0;
  store.vx[i] = -store.vx[i];
  store.vy[i] = -store.vy[i];
  return true;
}
