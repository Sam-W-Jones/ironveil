import type { Point } from '../data/schemas';
import type { Arena } from './arena';
import { endBullet, hasHit } from './bulletEnds';
import type { BulletStore } from './bulletStore';
import { bounceOff } from './bounce';
import { slowDown } from './hang';
import { MAX_MOVE_PER_PASS } from './limits';
import { isStopped } from './solid';
import { comeBack } from './comeBack';

/** How bullets move. What they are, and how they are kept, is in bulletStore.ts. */

export * from './bulletEnds';
export * from './bulletStore';
export * from './makers';
export { offFloor, touchesSolid } from './solid';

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
    noteMuzzleStop(store, i);
    endBullet(store, i, true);
    return false;
  }
  store.prevX[i] = store.x[i];
  store.prevY[i] = store.y[i];
  return true;
}

/** A shot that cover stopped at the muzzle, before it flew: where, and what it was. */
export interface MuzzleStop {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
}

/** Most kept for a step: a ring fired point blank is not worth more. */
const MOST_MUZZLE_STOPS = 64;
const muzzleStops = new WeakMap<BulletStore, MuzzleStop[]>();

/** Notes that bullet i ended where it started, against cover: a phantom or a hollow one never does. */
function noteMuzzleStop(store: BulletStore, i: number): void {
  if (store.hollow[i] === 1 || store.phantom[i] > 0) return;
  let stops = muzzleStops.get(store);
  if (!stops) muzzleStops.set(store, (stops = []));
  if (stops.length >= MOST_MUZZLE_STOPS) return;
  stops.push({ x: stop.x, y: stop.y, radius: store.radius[i], damage: store.damage[i] });
}

/**
 * The shots a store's cover stopped at the muzzle since the last call, which
 * empties the list. Whoever fires into a room reads them, as a crate is hurt
 * by one fired against it.
 */
export function takeMuzzleStops(store: BulletStore): readonly MuzzleStop[] {
  const stops = muzzleStops.get(store);
  if (!stops || stops.length === 0) return [];
  muzzleStops.set(store, []);
  return stops;
}

/** A round place where bullets fly at a share of their pace, as near a mech whose core keeps the air still. */
export interface SlowField {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly pace: number;
}

/**
 * Moves every bullet one step, ending those that reach a wall or cover, or
 * are out of range or life, unless they bounce or come back. `targets` is
 * what homing bullets follow. `pace`
 * is the share of a step they get, as under a stillness: their turning, range
 * and life slow with them, so they still go everywhere they would have gone.
 * `struck` is told of each one that a wall or cover stops, just before it ends
 * or bounces, and of the place it was stopped at, which is where it would have gone next.
 * Those inside `field` go at its pace, of whatever theirs is.
 */
export function stepBullets(
  store: BulletStore,
  arena: Arena,
  targets: readonly Target[] = [],
  pace = 1,
  struck?: (store: BulletStore, i: number, stoppedAt: Point) => void,
  field?: SlowField,
): void {
  let i = 0;
  while (i < store.count) {
    // One that circles you has been carried round already: see orbits.ts.
    if (store.orbit[i] > 0) {
      i += 1;
      continue;
    }
    // Spent before it moves, so it was there to hit something for its last step.
    if (store.life[i] <= 0 || (store.range[i] <= 0 && !comeBack(store, i))) {
      endBullet(store, i, false);
      continue;
    }
    if (store.phantom[i] > 0) store.phantom[i] += 1;
    const here = field && isIn(store, i, field) ? pace * field.pace : pace;
    if (store.homing[i] > 0) steer(store, i, targets, here);
    if (store.hang[i] > 0) slowDown(store, i, here);
    if (moveBullet(store, i, arena, here)) {
      i += 1;
      continue;
    }
    struck?.(store, i, stop);
    if (bounceOff(store, i, stop, arena) || comeBack(store, i)) i += 1;
    // The last bullet, not yet moved this step, now sits at i and moves next.
    else endBullet(store, i, true);
  }
}

/** Whether bullet i is in a slow field. */
const isIn = (store: BulletStore, i: number, { x, y, radius }: SlowField): boolean =>
  Math.hypot(store.x[i] - x, store.y[i] - y) < radius;

/** Where sweep last stopped a bullet: the place it would have gone to. Kept here so that none is made each time. */
const stop: { x: number; y: number } = { x: 0, y: 0 };

/** What a homing bullet can follow. An enemy has an id, and the two of a pair share one: see hurtId in pair.ts. */
export type Target = Point & {
  readonly id?: number;
  readonly pair?: { readonly id: number } | null;
};

/** The target with an id, as a pair or an enemy has it, or null once it is gone. */
export function targetWith(targets: readonly Target[], id: number): Target | null {
  for (let k = 0; k < targets.length; k++) {
    if ((targets[k].pair?.id ?? targets[k].id) === id) return targets[k];
  }
  return null;
}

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
    const id = targets[k].pair?.id ?? targets[k].id;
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
 * Where bullet i will be in `steps` steps if nothing stops it, written into
 * `out`. It takes it to fly straight on, whatever its homing, and stops it at
 * the end of its range or life. For drawing its path: under a stillness, give
 * it as many steps as the bullet will get (see enemyPace in stillness.ts).
 */
export function bulletAfter(
  store: BulletStore,
  i: number,
  steps: number,
  out: { x: number; y: number },
): void {
  const vx = store.vx[i];
  const vy = store.vy[i];
  const range = store.range[i];
  // How many steps its range leaves it. One that never moves uses none up.
  const speed = range === Infinity ? 0 : Math.hypot(vx, vy);
  const left = Math.max(0, Math.min(steps, store.life[i], speed > 0 ? range / speed : Infinity));
  out.x = store.x[i] + vx * left;
  out.y = store.y[i] + vy * left;
}

/**
 * Turns bullet i toward the nearest target, by no more than its homing. Its
 * speed stays the same. One that has passed through an enemy goes on to the
 * next, and does not turn back to the one it can no longer hit.
 */
function steer(store: BulletStore, i: number, targets: readonly Target[], pace: number): void {
  // One that hunts bullets is steered elsewhere: see hunters.ts.
  if (store.seeks[i] < 0) return;
  if (store.wander[i] > 0) {
    drift(store, i, pace);
    return;
  }
  const passed = store.hits[i] > 0 ? (id: number): boolean => hasHit(store, i, id) : undefined;
  const sent = store.seeks[i] > 0 ? targetWith(targets, store.seeks[i] - 1) : null;
  const target = sent ?? nearestTarget(targets, store.x[i], store.y[i], passed);
  if (!target) return;
  const vx = store.vx[i];
  const vy = store.vy[i];
  const dx = target.x - store.x[i];
  const dy = target.y - store.y[i];
  // The angle from its heading to the target, from -π to π.
  const off = Math.atan2(vx * dy - vy * dx, vx * dx + vy * dy);
  const most = store.homing[i] * pace;
  const turn = Math.min(most, Math.max(-most, off));
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  store.vx[i] = vx * cos - vy * sin;
  store.vy[i] = vx * sin + vy * cos;
}

/** Turns a wandering bullet along its curve, and counts down the steps it has left. Its speed stays the same. */
function drift(store: BulletStore, i: number, pace: number): void {
  store.wander[i] -= pace;
  const turn = store.curl[i] * pace;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const vx = store.vx[i];
  const vy = store.vy[i];
  store.vx[i] = vx * cos - vy * sin;
  store.vy[i] = vx * sin + vy * cos;
}

/**
 * Moves bullet i through `pace` of a step. Returns false if it reached a wall
 * or cover. Its last stretch stops exactly at its range, and it is gone in the
 * step after, so it can still hit something on that stretch.
 */
function moveBullet(store: BulletStore, i: number, arena: Arena, pace: number): boolean {
  store.prevX[i] = store.x[i];
  store.prevY[i] = store.y[i];
  store.life[i] -= pace;
  const left = store.range[i];
  const vx = store.vx[i] * pace;
  const vy = store.vy[i] * pace;
  if (left === Infinity) return sweep(store, i, vx, vy, arena);
  const length = Math.hypot(vx, vy);
  const share = length > left ? left / length : 1;
  store.range[i] = share < 1 ? 0 : left - length;
  return sweep(store, i, vx * share, vy * share, arena);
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
  // One pass even when still, so a block moved onto a bullet removes it.
  const passes = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / MAX_MOVE_PER_PASS));
  for (let pass = 1; pass <= passes; pass++) {
    // From the start each time, so the last pass lands exactly on the full step.
    const share = pass / passes;
    const x = startX + dx * share;
    const y = startY + dy * share;
    if (isStopped(store, i, x, y, arena)) {
      stop.x = x;
      stop.y = y;
      return false;
    }
    store.x[i] = x;
    store.y[i] = y;
  }
  return true;
}
