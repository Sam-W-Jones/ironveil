import { isPhantom, removeBullet, type BulletStore } from './bullets';
import { flare } from './gear';
import { buildBulletGrid, queryBulletGrid } from './grid';
import { bulletMeets } from './hits';
import type { World } from './world';

/**
 * Bullets that eat others (Phase 12: a pattern's `eats`): each takes out the
 * enemy bullets it meets, so many in all, and flies on. A phantom is not there
 * to be eaten. One eaten is gone as if a pulse had cleared it: it never bursts.
 */

/** Lets your bullets eat what they met in this step. It runs once everything has flown. Returns how many were eaten. */
export function eatBullets(world: World): number {
  const { playerBullets: yours, enemyBullets: theirs, enemyGrid: grid, found } = world;
  const mouths = eaters(yours);
  if (mouths.length === 0 || theirs.count === 0) return 0;
  // It was last sorted before they flew.
  buildBulletGrid(grid, theirs);
  const eaten = new Set<number>();
  for (const i of mouths) {
    const mover = {
      ...{ x: yours.x[i], y: yours.y[i] },
      ...{ prevX: yours.prevX[i], prevY: yours.prevY[i] },
    };
    const moved = Math.hypot(mover.x - mover.prevX, mover.y - mover.prevY);
    const reach = yours.radius[i] + moved + grid.maxStep;
    const count = queryBulletGrid(grid, theirs, mover.x, mover.y, reach, found);
    for (let k = 0; k < count && yours.eats[i] > 0; k++) {
      const other = found[k];
      if (eaten.has(other) || isPhantom(theirs, other)) continue;
      if (!bulletMeets(theirs, other, mover, yours.radius[i])) continue;
      eaten.add(other);
      yours.eats[i] -= 1;
      flare(world, 'eat', { x: theirs.x[other], y: theirs.y[other] });
    }
  }
  // From the end, so that the bullet a removal moves into a place is none of those to go.
  for (const i of [...eaten].sort((a, b) => b - a)) removeBullet(theirs, i);
  return eaten.size;
}

/** The bullets that can still eat. */
function eaters(store: BulletStore): number[] {
  const list: number[] = [];
  for (let i = 0; i < store.count; i++) if (store.eats[i] > 0) list.push(i);
  return list;
}
