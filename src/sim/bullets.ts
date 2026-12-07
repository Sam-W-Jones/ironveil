import type { Arena } from './arena';
import { circleTouchesRect } from './collision';
import { MAX_MOVE_PER_PASS } from './limits';
import { STEPS_PER_SECOND } from './time';

/**
 * Bullets (architecture rule 4): one typed array per property, so thousands
 * can move each step without making garbage. Live bullets fill indexes 0 to
 * count - 1; removing one moves the last into its place, so the order changes.
 *
 * Bullets pass through each other. One is removed the moment it reaches into
 * a wall or a cover block, from whichever side it comes (handover: walls and
 * cover stop bullets from both sides). Hits on mechs come in a later task.
 */
const COLUMNS = ['x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'radius', 'damage'] as const;
type Column = (typeof COLUMNS)[number];

export type BulletStore = {
  /** How many bullets are alive. */
  count: number;
  readonly capacity: number;
} & {
  /**
   * x and y: the centre now. prevX and prevY: where the last step started,
   * so the game can draw between steps. vx and vy: velocity in pixels per
   * step. radius: in pixels. damage: armour pips or health it removes on a
   * hit.
   */
  readonly [C in Column]: Float64Array;
};

export function createBulletStore(capacity: number): BulletStore {
  const store: Record<string, number | Float64Array> = { count: 0, capacity };
  for (const column of COLUMNS) store[column] = new Float64Array(capacity);
  return store as BulletStore;
}

/**
 * Adds a bullet at (x, y) heading at `angle` radians (0 is right, a quarter
 * turn is down) at `speed` px/s. It first moves in the next step. Returns
 * false, adding nothing, when the store is full.
 */
export function spawnBullet(
  store: BulletStore,
  x: number,
  y: number,
  angle: number,
  speed: number,
  radius: number,
  damage = 1,
): boolean {
  if (store.count >= store.capacity) return false;
  const i = store.count;
  store.count += 1;
  const perStep = speed / STEPS_PER_SECOND;
  store.x[i] = x;
  store.y[i] = y;
  store.prevX[i] = x;
  store.prevY[i] = y;
  store.vx[i] = Math.cos(angle) * perStep;
  store.vy[i] = Math.sin(angle) * perStep;
  store.radius[i] = radius;
  store.damage[i] = damage;
  return true;
}

/**
 * Carries bullet i (dx, dy) further at once, checking for walls and cover on
 * the way, and draws it from there: shooters use this to start bullets at
 * the end of a gun rather than at its middle. A bullet that reaches a wall or
 * cover on the way is removed, and this returns false.
 */
export function carryBullet(
  store: BulletStore,
  i: number,
  dx: number,
  dy: number,
  arena: Arena,
): boolean {
  if (!sweep(store, i, dx, dy, arena)) {
    removeBullet(store, i);
    return false;
  }
  store.prevX[i] = store.x[i];
  store.prevY[i] = store.y[i];
  return true;
}

/** Moves every bullet one step, removing those that reach a wall or cover. */
export function stepBullets(store: BulletStore, arena: Arena): void {
  let i = 0;
  while (i < store.count) {
    if (moveBullet(store, i, arena)) i += 1;
    // The last bullet, not yet moved this step, now sits at i and moves next.
    else removeBullet(store, i);
  }
}

/** Removes bullet i by moving the last bullet into its place. */
export function removeBullet(store: BulletStore, i: number): void {
  store.count -= 1;
  const last = store.count;
  if (i === last) return;
  for (const column of COLUMNS) {
    const values = store[column];
    values[i] = values[last];
  }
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

/** Moves bullet i through one step. Returns false if it reached a wall or cover. */
function moveBullet(store: BulletStore, i: number, arena: Arena): boolean {
  store.prevX[i] = store.x[i];
  store.prevY[i] = store.y[i];
  return sweep(store, i, store.vx[i], store.vy[i], arena);
}

/**
 * Moves bullet i by (dx, dy) in passes of at most MAX_MOVE_PER_PASS, checking
 * after each, so a fast bullet cannot jump a thin block. Returns false, and
 * leaves the bullet where it was, if it reached a wall or cover on the way.
 */
function sweep(store: BulletStore, i: number, dx: number, dy: number, arena: Arena): boolean {
  const startX = store.x[i];
  const startY = store.y[i];
  const radius = store.radius[i];
  // One pass even when still, so a block moved onto a bullet removes it.
  const passes = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / MAX_MOVE_PER_PASS));
  let x = startX;
  let y = startY;
  for (let pass = 1; pass <= passes; pass++) {
    // From the start each time, so the last pass lands exactly on the full step.
    const share = pass / passes;
    x = startX + dx * share;
    y = startY + dy * share;
    if (touchesSolid(x, y, radius, arena)) return false;
  }
  store.x[i] = x;
  store.y[i] = y;
  return true;
}
