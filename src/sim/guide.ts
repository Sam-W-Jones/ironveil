import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { stepsIn, STEPS_PER_SECOND } from './time';
import type { World } from './world';

/**
 * Bullets that go where you point (Phase 12: a head's `guide`): each of yours
 * turns toward the aim point in every step, by so much at most, until it hits
 * something or is spent. One that gets there goes round it, so one with no end
 * to its range or its life is given an end. A shell, which is thrown, falls where
 * it was thrown, and one that circles you is not yet on its way.
 */

/** Closer than this it has no way to turn to, in pixels. */
const THERE = 1;

export function guideShots(world: World, stats: MechStats, aimAt: Point | null): void {
  if (stats.turnDeg <= 0 || !aimAt) return;
  const { playerBullets: store } = world;
  const longest = stepsIn(world.tuning.strange.guideMs);
  const most = (stats.turnDeg * Math.PI) / 180 / STEPS_PER_SECOND;
  for (let i = 0; i < store.count; i++) {
    if (store.orbit[i] > 0) continue;
    if (store.range[i] === Infinity && store.life[i] === Infinity) store.life[i] = longest;
    const vx = store.vx[i];
    const vy = store.vy[i];
    const dx = aimAt.x - store.x[i];
    const dy = aimAt.y - store.y[i];
    if (Math.hypot(dx, dy) < THERE) continue;
    // The angle from its heading to the aim point, from -π to π.
    const off = Math.atan2(vx * dy - vy * dx, vx * dx + vy * dy);
    const turn = Math.min(most, Math.max(-most, off));
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    store.vx[i] = vx * cos - vy * sin;
    store.vy[i] = vx * sin + vy * cos;
  }
}
