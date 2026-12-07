import type { Tuning } from '../config/tuning';
import type { Arena } from './arena';
import { spawnBullet, touchesSolid, type BulletStore } from './bullets';
import { MAX_ENEMY_BULLETS } from './limits';
import type { Rng } from './rng';

/**
 * Stress mode (?stress=N): keeps N enemy bullets flying about the room, so
 * bullets can be seen, and timed, before anything shoots. The player cannot
 * be hit while it is on.
 */

/** Tries at a random spot for each bullet before giving up until the next step. */
const SPOT_TRIES = 16;

/**
 * Reads N from the URL. Anything but a whole number is 0, which is off, and
 * N is capped at the size of the enemy bullet store.
 */
export function parseStress(text: string | null): number {
  if (text === null || !/^\d+$/.test(text)) return 0;
  return Math.min(Number(text), MAX_ENEMY_BULLETS);
}

/**
 * Adds enemy bullets until there are `target`, each at a random spot on the
 * floor clear of cover, heading in a random direction. Bullets that hit a
 * wall or cover are replaced the same way, so they reappear about the room.
 */
export function topUpStress(
  bullets: BulletStore,
  target: number,
  arena: Arena,
  rng: Rng,
  settings: Tuning['stress'],
): void {
  const { radius, speedMin, speedMax } = settings;
  const { floor } = arena;
  const missing = Math.min(target, bullets.capacity) - bullets.count;
  for (let n = 0; n < missing; n++) {
    for (let tries = 0; tries < SPOT_TRIES; tries++) {
      const x = floor.x + radius + rng.next() * (floor.w - 2 * radius);
      const y = floor.y + radius + rng.next() * (floor.h - 2 * radius);
      if (touchesSolid(x, y, radius, arena)) continue;
      const angle = rng.next() * 2 * Math.PI;
      const speed = speedMin + rng.next() * (speedMax - speedMin);
      spawnBullet(bullets, x, y, angle, speed, radius);
      break;
    }
  }
}
