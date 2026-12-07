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
const COLUMNS = ['x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'radius'] as const;
type Column = (typeof COLUMNS)[number];

export type BulletStore = {
  /** How many bullets are alive. */
  count: number;
  readonly capacity: number;
} & {
  /**
   * x and y: the centre now. prevX and prevY: where the last step started,
   * so the game can draw between steps. vx and vy: velocity in pixels per
   * step. radius: in pixels.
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

/**
 * Moves bullet i through its step in passes of at most MAX_MOVE_PER_PASS,
 * checking after each, so a fast bullet cannot jump a thin block. Returns
 * false if it reached a wall or cover on the way.
 */
function moveBullet(store: BulletStore, i: number, arena: Arena): boolean {
  const startX = store.x[i];
  const startY = store.y[i];
  const dx = store.vx[i];
  const dy = store.vy[i];
  const radius = store.radius[i];
  store.prevX[i] = startX;
  store.prevY[i] = startY;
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
