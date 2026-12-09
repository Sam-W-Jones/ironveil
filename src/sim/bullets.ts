import type { Arena } from './arena';
import { circleTouchesRect } from './collision';
import { HIT_MEMORY, MAX_MOVE_PER_PASS } from './limits';
import { STEPS_PER_SECOND } from './time';

/**
 * Bullets (architecture rule 4): one typed array per property, so thousands
 * can move each step without making garbage. Live bullets fill indexes 0 to
 * count - 1; removing one moves the last into its place, so the order changes.
 *
 * Bullets pass through each other. One is removed the moment it reaches into
 * a wall or a cover block, from whichever side it comes (handover: walls and
 * cover stop bullets from both sides). A bullet with a range is removed
 * once it has flown that far. A piercing bullet passes through enemies, and
 * remembers each one it hits so it never hits one twice.
 */
const COLUMNS = [
  'x',
  'y',
  'prevX',
  'prevY',
  'vx',
  'vy',
  'radius',
  'damage',
  'range',
  'pierce',
  'hits',
] as const;
type Column = (typeof COLUMNS)[number];

export type BulletStore = {
  /** How many bullets are alive. */
  count: number;
  readonly capacity: number;
} & {
  /**
   * The ids of the enemies each bullet has hit: bullet i's are at
   * i × HIT_MEMORY onward, `hits[i]` of them.
   */
  readonly hitIds: Int32Array;
} & {
  /**
   * x and y: the centre now. prevX and prevY: where the last step started,
   * so the game can draw between steps. vx and vy: velocity in pixels per
   * step. radius: in pixels. damage: armour pips or health it removes on a
   * hit. range: how much farther it may fly, in pixels, Infinity for no
   * limit. pierce: how many more enemies it may pass through. hits: how many
   * enemies it has hit.
   */
  readonly [C in Column]: Float64Array;
};

export function createBulletStore(capacity: number): BulletStore {
  const store: Record<string, number | Float64Array | Int32Array> = {
    count: 0,
    capacity,
    hitIds: new Int32Array(capacity * HIT_MEMORY),
  };
  for (const column of COLUMNS) store[column] = new Float64Array(capacity);
  return store as BulletStore;
}

/** What a bullet does besides fly: see spawnBullet. */
export interface BulletTraits {
  readonly damage: number;
  /** How far it flies before it is gone, in pixels. Infinity for no limit. */
  readonly range: number;
  /** How many enemies it passes through before one stops it. */
  readonly pierce: number;
}

/** A plain bullet: 1 damage, no range, no piercing. */
export const PLAIN_BULLET: BulletTraits = { damage: 1, range: Infinity, pierce: 0 };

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
  traits: BulletTraits = PLAIN_BULLET,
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
  store.damage[i] = traits.damage;
  store.range[i] = traits.range;
  store.pierce[i] = Math.min(traits.pierce, HIT_MEMORY - 1);
  store.hits[i] = 0;
  return true;
}

/** Whether bullet i has already hit the enemy with this id. */
export function hasHit(store: BulletStore, i: number, id: number): boolean {
  const start = i * HIT_MEMORY;
  const end = start + store.hits[i];
  for (let k = start; k < end; k++) if (store.hitIds[k] === id) return true;
  return false;
}

/**
 * Records that bullet i hit the enemy with this id. Returns whether it
 * passes through and flies on, using up one of its pierces; if not, the
 * caller removes it.
 */
export function passThrough(store: BulletStore, i: number, id: number): boolean {
  if (store.pierce[i] <= 0) return false;
  store.pierce[i] -= 1;
  store.hitIds[i * HIT_MEMORY + store.hits[i]] = id;
  store.hits[i] += 1;
  return true;
}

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
  const { hitIds } = store;
  hitIds.copyWithin(i * HIT_MEMORY, last * HIT_MEMORY, last * HIT_MEMORY + store.hits[i]);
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
 * Moves bullet i through one step. Returns false if it reached a wall or
 * cover, or had already flown its range. Its last stretch stops exactly at
 * its range, and it is gone in the step after, so it can still hit
 * something on that stretch.
 */
function moveBullet(store: BulletStore, i: number, arena: Arena): boolean {
  store.prevX[i] = store.x[i];
  store.prevY[i] = store.y[i];
  const left = store.range[i];
  if (left === Infinity) return sweep(store, i, store.vx[i], store.vy[i], arena);
  if (left <= 0) return false;
  const length = Math.hypot(store.vx[i], store.vy[i]);
  const share = length > left ? left / length : 1;
  store.range[i] = share < 1 ? 0 : left - length;
  return sweep(store, i, store.vx[i] * share, store.vy[i] * share, arena);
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
