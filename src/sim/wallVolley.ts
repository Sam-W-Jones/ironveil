import type { PatternDef } from '../data/schemas';
import type { Arena } from './arena';
import { carryBullet, spawnBullet, type BulletStore, type BulletTraits } from './bullets';
import type { Muzzle } from './patterns';
import type { Rng } from './rng';

/**
 * Fires a wall: the bullets start side by side, square to the way they all
 * go, but for those that would be in the gap. One with cover between it and
 * the shooter is lost, as it would be from the end of a gun.
 */
export function wallVolley(
  pattern: PatternDef,
  angle: number,
  muzzle: Muzzle,
  traits: BulletTraits,
  bullets: BulletStore,
  arena: Arena,
  rng: Rng,
): void {
  const { wall, bulletsPerVolley: n, speed, bulletRadius } = pattern;
  if (!wall) return;
  const { x, y, reach } = muzzle;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // The gap is always somewhere you could go: over the floor, not in a wall of the room.
  const half = wall.width / 2;
  const { floor } = arena;
  const low = Math.max(
    -half,
    reachTo(x, -sin, floor.x, floor.w),
    reachTo(y, cos, floor.y, floor.h),
  );
  const high = Math.min(
    half,
    -reachTo(x, sin, floor.x, floor.w),
    -reachTo(y, -cos, floor.y, floor.h),
  );
  const room = Math.max(0, high - low - wall.gap);
  const open = low + wall.gap / 2 + rng.next() * room;
  for (let i = 0; i < n; i++) {
    const side = n === 1 ? 0 : wall.width * (i / (n - 1) - 0.5);
    if (Math.abs(side - open) < wall.gap / 2) continue;
    if (!spawnBullet(bullets, x, y, angle, speed, bulletRadius, traits)) return;
    const dx = cos * reach - sin * side;
    const dy = sin * reach + cos * side;
    carryBullet(bullets, bullets.count - 1, dx, dy, arena);
  }
}

/**
 * How far back along one axis a line may run before it leaves the floor: the
 * least s, 0 or less, for which start + s × step is still between from and
 * from + size. -Infinity for a line that never leaves that way.
 */
function reachTo(start: number, step: number, from: number, size: number): number {
  if (step > 1e-9) return Math.min(0, (from - start) / step);
  if (step < -1e-9) return Math.min(0, (from + size - start) / step);
  return -Infinity;
}
