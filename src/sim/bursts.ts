import type { Point } from '../data/schemas';
import type { Arena } from './arena';
import { nearestTarget, type BulletStore } from './bullets';
import { doubleVolley, type PhantomSource } from './phantoms';
import { fireVolley } from './patterns';
import type { Rng } from './rng';
import type { Sky } from './shells';

/**
 * Bursts (plan, Phase 4): a pattern fired where a bullet ends or a shell
 * lands. Its bullets join the same side's store. `phantoms` may double an
 * enemy's, as it does any volley of theirs. With a `sky` a burst may throw
 * shells too, as a cluster does. A burst is as much `hard`er than its pattern
 * says as the shot it comes from was.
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
  phantoms: PhantomSource | null = null,
  sky: Sky | null = null,
  hard = 1,
): void {
  const pattern = bullets.patterns.get(id);
  // parseContent refuses a burst that does not exist.
  if (!pattern) throw new Error(`no "${id}" pattern`);
  const target = nearestTarget(targets, x, y);
  const muzzle = { x, y, facing: heading, reach: 0, target, hard };
  const from = bullets.count;
  fireVolley(pattern, 0, pattern.damage, muzzle, bullets, arena, rng, sky);
  doubleVolley(bullets, from, muzzle, arena, phantoms);
}

/** Fires the burst of every bullet that has ended since the last call. */
export function fireBursts(
  bullets: BulletStore,
  targets: readonly Point[],
  arena: Arena,
  rng: Rng,
  phantoms: PhantomSource | null = null,
  sky: Sky | null = null,
): void {
  const { ends, burstIds } = bullets;
  // One that starts against a wall may end at once and burst in turn, which
  // makes the list longer as it goes. MAX_BURST_CHAIN bounds that.
  for (let k = 0; k < ends.count; k++) {
    const id = burstIds[ends.burst[k]];
    // What bursts from a bullet belongs to whoever fired it.
    bullets.maker = ends.origin[k];
    fireBurst(
      bullets,
      id,
      ends.x[k],
      ends.y[k],
      ends.heading[k],
      targets,
      arena,
      rng,
      phantoms,
      sky,
      ends.hard[k],
    );
  }
  bullets.maker = -1;
  ends.count = 0;
}
