import type { Enemy } from '../../src/sim/enemies';
import { plateOf } from '../../src/sim/enemy';
import type { World } from '../../src/sim/world';
import type { Profile } from './gunner';
import { DIRECTIONS } from './moves';
import { isPlated, isScreened, offFront } from './plates';
import { inSight } from './runWalk';

/**
 * How well a mech standing at (x, y) would shoot `target`: the range its guns
 * like, a clear line, round the side of a plate, and clear of the walls.
 * More is better. `route` is the way the cleared route to a target it has no
 * line to would go, one of the 16.
 */
export function shootValue(
  world: World,
  target: Enemy | null,
  profile: Profile,
  x: number,
  y: number,
  way: number,
  route: number | null,
): number {
  let shoot = 0;
  if (target) {
    const d = Math.hypot(target.x - x, target.y - y);
    // Round a plate, near enough to be quicker than it turns.
    const own = profile.melee ? target.def.radius : 0;
    const [lo, hi] = plateOf(target) && !own ? [60, 120] : [profile.lo + own, profile.hi + own];
    shoot += d < lo ? -(lo - d) / 90 : d > hi ? -(d - hi) / 120 : 0.4;
    if (plateOf(target)) {
      shoot += 3 * offFront(target, { x, y }) - (isPlated(target, { x, y }) ? 1.5 : 0);
    }
    if (isScreened(target, { x, y }, world.enemies)) shoot -= 1;
    shoot += !profile.needsLine || inSight(world.arena, { x, y }, target, 14) ? 1 : -1.2;
    const apart = route === null ? 9 : Math.min((way - route + 16) % 16, (route - way + 16) % 16);
    if (way < DIRECTIONS && apart <= 1) shoot += 0.7;
  }
  const { floor } = world.arena;
  const edge = Math.min(x - floor.x, floor.x + floor.w - x, y - floor.y, floor.y + floor.h - y);
  if (edge < 50) shoot -= ((50 - edge) / 50) * 0.8;
  return shoot;
}
