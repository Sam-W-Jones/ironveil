import { isPhantom, type BulletStore } from './bullets';
import { queryBulletGrid, type BulletGrid } from './grid';

/** A circle's centre now and at the start of the last step. */
export interface Mover {
  readonly x: number;
  readonly y: number;
  readonly prevX: number;
  readonly prevY: number;
}

/**
 * Finds a bullet that touched a moving circle at any moment of the last
 * step, not only at its end, so a fast bullet can never slip through the
 * hitbox between two steps. Returns the bullet's index, or -1 if none did.
 * A phantom never touches anything.
 * `found` is scratch space for the grid search, as long as the store, so it
 * can never fill up.
 */
export function findHit(
  grid: BulletGrid,
  bullets: BulletStore,
  circle: Mover,
  radius: number,
  found: Int32Array,
): number {
  // A bullet whose path met the circle's can now be no further away than
  // touching, plus how far the two moved apart since.
  const moved = Math.hypot(circle.x - circle.prevX, circle.y - circle.prevY);
  const reach = radius + moved + grid.maxStep;
  const count = queryBulletGrid(grid, bullets, circle.x, circle.y, reach, found);
  for (let k = 0; k < count; k++) {
    if (isPhantom(bullets, found[k])) continue;
    if (bulletMeets(bullets, found[k], circle, radius)) return found[k];
  }
  return -1;
}

/**
 * Whether bullet i touched a moving circle at any moment of the last step.
 * Both are taken to move in straight lines over the step. Touching edges do
 * not count.
 */
export function bulletMeets(
  bullets: BulletStore,
  i: number,
  circle: Mover,
  radius: number,
): boolean {
  const touch = radius + bullets.radius[i];
  // Where the bullet was against the circle at the start of the step, and
  // how that changed over it.
  const startX = bullets.prevX[i] - circle.prevX;
  const startY = bullets.prevY[i] - circle.prevY;
  const driftX = bullets.x[i] - bullets.prevX[i] - (circle.x - circle.prevX);
  const driftY = bullets.y[i] - bullets.prevY[i] - (circle.y - circle.prevY);
  return closestSquared(startX, startY, driftX, driftY) < touch * touch;
}

/**
 * The way from a moving circle's centre to where bullet i first touched it in
 * the last step, in radians. For a bullet that met it: see bulletMeets. One
 * that was touching already came from where it was.
 */
export function meetingAngle(
  bullets: BulletStore,
  i: number,
  circle: Mover,
  radius: number,
): number {
  const x = bullets.prevX[i] - circle.prevX;
  const y = bullets.prevY[i] - circle.prevY;
  const dx = bullets.x[i] - bullets.prevX[i] - (circle.x - circle.prevX);
  const dy = bullets.y[i] - bullets.prevY[i] - (circle.y - circle.prevY);
  const touch = radius + bullets.radius[i];
  // The first t from 0 to 1 at which (x, y) + t × (dx, dy) is `touch` long.
  const a = dx * dx + dy * dy;
  const b = x * dx + y * dy;
  const c = x * x + y * y - touch * touch;
  const t = a > 0 && c > 0 ? Math.max(0, (-b - Math.sqrt(Math.max(0, b * b - a * c))) / a) : 0;
  return Math.atan2(y + dy * t, x + dx * t);
}

/**
 * Whether two moving circles came closer than `touch`, the sum of their
 * radii, at any moment of the last step, in the same way as bulletMeets.
 */
export function moversMeet(a: Mover, b: Mover, touch: number): boolean {
  const startX = b.prevX - a.prevX;
  const startY = b.prevY - a.prevY;
  const driftX = b.x - b.prevX - (a.x - a.prevX);
  const driftY = b.y - b.prevY - (a.y - a.prevY);
  return closestSquared(startX, startY, driftX, driftY) < touch * touch;
}

/** The smallest squared length of (x, y) + t × (dx, dy) for t from 0 to 1. */
export function closestSquared(x: number, y: number, dx: number, dy: number): number {
  const length = dx * dx + dy * dy;
  const t = length > 0 ? Math.min(1, Math.max(0, -(x * dx + y * dy) / length)) : 0;
  const cx = x + dx * t;
  const cy = y + dy * t;
  return cx * cx + cy * cy;
}
