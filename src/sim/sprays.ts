import type { Point } from '../data/schemas';
import { fireVolley } from './patterns';
import type { World } from './world';

/**
 * Fires a pattern of yours from a place, once, outside any arm (Phase 12): for
 * what a part does besides shoot. Its bullets are yours like any. The pattern
 * must be one volley: content checks that of the patterns parts name.
 */
export function sprayFrom(
  world: World,
  patternId: string,
  from: Point,
  facing: number,
  damage?: number,
): void {
  const pattern = world.content.patterns.get(patternId);
  // parseContent refuses a part that names a pattern that is not there.
  if (!pattern) throw new Error(`no "${patternId}" pattern`);
  world.tally.sprays += 1;
  const muzzle = { x: from.x, y: from.y, facing, reach: 0, target: null };
  const sky = { shells: world.shells, side: 'player' } as const;
  fireVolley(
    pattern,
    0,
    damage ?? pattern.damage,
    muzzle,
    world.playerBullets,
    world.arena,
    world.rng,
    sky,
  );
}
