import type { BulletStore } from './bulletStore';

/**
 * A bullet that hangs (Phase 12: a pattern's `hangMs`): it slows evenly to
 * rest, then waits where it is until something meets it or its life is over.
 */

/** The share of its speed one keeps at rest. It goes nowhere, but still has a way it was going, for its burst. */
const AT_REST = 1e-9;

/** Slows bullet i by one step, or by `pace` of one. It is at rest once its steps have run out. */
export function slowDown(store: BulletStore, i: number, pace: number): void {
  const left = store.hang[i];
  const next = Math.max(0, left - pace);
  const share = Math.max(AT_REST, next / left);
  store.hang[i] = next;
  store.vx[i] *= share;
  store.vy[i] *= share;
}
