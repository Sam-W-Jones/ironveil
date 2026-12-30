import type { Point } from '../data/schemas';
import type { Arena } from './arena';
import { endBullet, hasHit, type BulletStore } from './bulletStore';
import { circleTouchesRect } from './collision';
import { MAX_MOVE_PER_PASS } from './limits';

/** How bullets move. What they are, and how they are kept, is in bulletStore.ts. */

export * from './bulletStore';

/**
 * Carries bullet i (dx, dy) further at once, checking for walls and cover on
 * the way, and draws it from there: shooters use this to start bullets at
 * the end of a gun rather than at its middle, so its range counts from
 * there. A bullet that reaches a wall or cover on the way is removed, and
 * this returns false.
 */
export function carryBullet(
  store: BulletStore,
  i: number,
  dx: number,
  dy: number,
  arena: Arena,
): boolean {
  if (!sweep(store, i, dx, dy, arena)) {
    endBullet(store, i, true);
    return false;
  }
  store.prevX[i] = store.x[i];
  store.prevY[i] = store.y[i];
  return true;
}

/**
 * Moves every bullet one step, ending those that reach a wall or cover, or
 * are out of range or life. `targets` is what homing bullets follow.
 */
export function stepBullets(
  store: BulletStore,
  arena: Arena,
  targets: readonly Target[] = [],
): void {
  let i = 0;
  while (i < store.count) {
    // Spent before it moves, so it was there to hit something for its last step.
    if (store.range[i] <= 0 || store.life[i] <= 0) {
      endBullet(store, i, false);
      continue;
    }
    if (store.homing[i] > 0) steer(store, i, targets);
    if (moveBullet(store, i, arena)) i += 1;
    // The last bullet, not yet moved this step, now sits at i and moves next.
    else endBullet(store, i, true);
  }
}

/** What a homing bullet can follow. An enemy has an id. */
export type Target = Point & { readonly id?: number };

/** The target nearest (x, y) that is not to be passed over, or null when there is none. */
export function nearestTarget(
  targets: readonly Target[],
  x: number,
  y: number,
  passOver?: (id: number) => boolean,
): Target | null {
  let nearest: Target | null = null;
  let best = Infinity;
  for (let k = 0; k < targets.length; k++) {
    const { id } = targets[k];
    if (passOver && id !== undefined && passOver(id)) continue;
    const dx = targets[k].x - x;
    const dy = targets[k].y - y;
    const squared = dx * dx + dy * dy;
    if (squared >= best) continue;
    best = squared;
    nearest = targets[k];
  }
  return nearest;
}

/**
 * Whether a circle reaches past the floor's edge or into a cover block: the
 * places a bullet cannot be.
 */
export function touchesSolid(x: number, y: number, radius: number, arena: Arena): boolean {
  const { floor, cover } = arena;
  if (
    x - radius < floor.x ||
    x + radius > floor.x + floor.w ||
    y - radius < floor.y ||
    y + radius > floor.y + floor.h
  ) {
    return true;
  }
  for (let i = 0; i < cover.length; i++) {
    if (circleTouchesRect(x, y, radius, cover[i])) return true;
  }
  return false;
}

/**
 * Turns bullet i toward the nearest target, by no more than its homing. Its
 * speed stays the same. One that has passed through an enemy goes on to the
 * next, and does not turn back to the one it can no longer hit.
 */
function steer(store: BulletStore, i: number, targets: readonly Target[]): void {
  const passed = store.hits[i] > 0 ? (id: number): boolean => hasHit(store, i, id) : undefined;
  const target = nearestTarget(targets, store.x[i], store.y[i], passed);
  if (!target) return;
  const vx = store.vx[i];
  const vy = store.vy[i];
  const dx = target.x - store.x[i];
  const dy = target.y - store.y[i];
  // The angle from its heading to the target, from -π to π.
  const off = Math.atan2(vx * dy - vy * dx, vx * dx + vy * dy);
  const turn = Math.min(store.homing[i], Math.max(-store.homing[i], off));
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  store.vx[i] = vx * cos - vy * sin;
  store.vy[i] = vx * sin + vy * cos;
}

/**
 * Moves bullet i through one step. Returns false if it reached a wall or
 * cover. Its last stretch stops exactly at its range, and it is gone in the
 * step after, so it can still hit something on that stretch.
 */
function moveBullet(store: BulletStore, i: number, arena: Arena): boolean {
  store.prevX[i] = store.x[i];
  store.prevY[i] = store.y[i];
  store.life[i] -= 1;
  const left = store.range[i];
  if (left === Infinity) return sweep(store, i, store.vx[i], store.vy[i], arena);
  const length = Math.hypot(store.vx[i], store.vy[i]);
  const share = length > left ? left / length : 1;
  store.range[i] = share < 1 ? 0 : left - length;
  return sweep(store, i, store.vx[i] * share, store.vy[i] * share, arena);
}

/**
 * Moves bullet i by (dx, dy) in passes of at most MAX_MOVE_PER_PASS, checking
 * after each, so a fast bullet cannot jump a thin block. Returns false if it
 * reached a wall or cover on the way, and leaves it at the last place it was
 * clear of them, which is where it bursts if it does.
 */
function sweep(store: BulletStore, i: number, dx: number, dy: number, arena: Arena): boolean {
  const startX = store.x[i];
  const startY = store.y[i];
  const radius = store.radius[i];
  // One pass even when still, so a block moved onto a bullet removes it.
  const passes = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / MAX_MOVE_PER_PASS));
  for (let pass = 1; pass <= passes; pass++) {
    // From the start each time, so the last pass lands exactly on the full step.
    const share = pass / passes;
    const x = startX + dx * share;
    const y = startY + dy * share;
    if (touchesSolid(x, y, radius, arena)) return false;
    store.x[i] = x;
    store.y[i] = y;
  }
  return true;
}
