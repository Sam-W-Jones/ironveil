import type { Point } from '../data/schemas';
import type { Arena } from './arena';
import { nearestTarget, type BulletStore } from './bullets';
import { fireVolley } from './patterns';
import type { Rng } from './rng';

/**
 * Bursts (plan, Phase 4): a pattern fired where a bullet ends or a shell
 * lands. Its bullets join the same side's store.
 */

/** Fires burst `id` from (x, y), centred on `heading`, or on the nearest target if it aims. */
export function fireBurst(
  bullets: BulletStore,
  id: string,
  x: number,
  y: number,
  heading: number,
  targets: readonly Point[],
  arena: Arena,
  rng: Rng,
): void {
  const pattern = bullets.patterns.get(id);
  // parseContent refuses a burst that does not exist.
  if (!pattern) throw new Error(`no "${id}" pattern`);
  const muzzle = { x, y, facing: heading, reach: 0, target: nearestTarget(targets, x, y) };
  fireVolley(pattern, 0, pattern.damage, muzzle, bullets, arena, rng, null);
}

/** Fires the burst of every bullet that has ended since the last call. */
export function fireBursts(
  bullets: BulletStore,
  targets: readonly Point[],
  arena: Arena,
  rng: Rng,
): void {
  const { ends, burstIds } = bullets;
  // One that starts against a wall may end at once and burst in turn, which
  // makes the list longer as it goes. MAX_BURST_CHAIN bounds that.
  for (let k = 0; k < ends.count; k++) {
    const id = burstIds[ends.burst[k]];
    fireBurst(bullets, id, ends.x[k], ends.y[k], ends.heading[k], targets, arena, rng);
  }
  ends.count = 0;
}
