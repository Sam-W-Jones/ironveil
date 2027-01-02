import type { BulletStore } from './bulletStore';
import type { World } from './world';

/**
 * Where shots have just struck something solid (plan, Phase 9), for the stage
 * to throw chips from and to mark. Nothing in the simulation reads them.
 */
export interface Impact {
  readonly x: number;
  readonly y: number;
  /** The way the shot was going, in radians. */
  readonly angle: number;
  readonly side: 'player' | 'enemy';
  /** Steps since: 0 in the step it struck. */
  age: number;
}

/** More than this many at once are not worth showing. */
export const MOST_IMPACTS = 32;

/**
 * Notes that something solid has stopped bullet i, which is still at the last
 * place it was clear of it. A hollow one ends far outside the walls and a
 * phantom hits nothing, so neither leaves a mark.
 */
export function noteImpact(
  world: World,
  side: Impact['side'],
  store: BulletStore,
  i: number,
): void {
  if (store.hollow[i] === 1 || store.phantom[i] > 0) return;
  noteStruck(world, side, store.x[i], store.y[i], Math.atan2(store.vy[i], store.vx[i]));
}

/** The same for a beam, which ends at what it strikes. */
export function noteStruck(
  { impacts }: World,
  side: Impact['side'],
  x: number,
  y: number,
  angle: number,
): void {
  if (impacts.length < MOST_IMPACTS) impacts.push({ x, y, angle, side, age: 0 });
}

/** The steps one is kept: a slow frame may take in several steps, and must not miss any. */
const KEPT = 6;

/** Ages them, and forgets those every frame has had time to see. */
export function ageImpacts({ impacts }: World): void {
  for (const impact of impacts) impact.age += 1;
  let old = 0;
  while (old < impacts.length && impacts[old].age > KEPT) old += 1;
  impacts.splice(0, old);
}
