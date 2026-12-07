import type { Rect } from '../data/schemas';

/** A circle's centre, which these functions move. */
export interface Position {
  x: number;
  y: number;
}

/**
 * Overlaps smaller than this are ignored, so a circle that was just pushed to
 * a block's edge is not pushed again by rounding error.
 */
export const TOUCH_TOLERANCE = 1e-9;

/**
 * How far a circle reaches into a rectangle: its radius minus the distance
 * from its centre to the rectangle. That is 0 when it only touches and less
 * when it is clear. A centre inside the rectangle adds its distance to the
 * nearest side, so the depth is then at least the radius.
 */
export function overlapDepth(pos: Position, radius: number, rect: Rect): number {
  const dx = pos.x - clamp(pos.x, rect.x, rect.x + rect.w);
  const dy = pos.y - clamp(pos.y, rect.y, rect.y + rect.h);
  if (dx !== 0 || dy !== 0) return radius - Math.sqrt(dx * dx + dy * dy);
  const left = pos.x - rect.x;
  const right = rect.x + rect.w - pos.x;
  const top = pos.y - rect.y;
  const bottom = rect.y + rect.h - pos.y;
  return radius + Math.min(left, right, top, bottom);
}

/** Whether a circle reaches into a rectangle by more than rounding error. */
export function overlaps(pos: Position, radius: number, rect: Rect): boolean {
  return overlapDepth(pos, radius, rect) > TOUCH_TOLERANCE;
}

/**
 * Pushes a circle out of a rectangle by the shortest way out. Moving into a
 * block's face therefore slides along it, and moving into a corner slips
 * round it. A centre inside the block leaves by the nearest side. Returns
 * whether the circle moved.
 */
export function pushCircleOutOfRect(pos: Position, radius: number, rect: Rect): boolean {
  if (!overlaps(pos, radius, rect)) return false;
  const dx = pos.x - clamp(pos.x, rect.x, rect.x + rect.w);
  const dy = pos.y - clamp(pos.y, rect.y, rect.y + rect.h);

  if (dx !== 0 || dy !== 0) {
    const dist = Math.sqrt(dx * dx + dy * dy);
    const push = (radius - dist) / dist;
    pos.x += dx * push;
    pos.y += dy * push;
    return true;
  }

  const left = pos.x - rect.x;
  const right = rect.x + rect.w - pos.x;
  const top = pos.y - rect.y;
  const bottom = rect.y + rect.h - pos.y;
  const nearest = Math.min(left, right, top, bottom);
  if (nearest === left) pos.x = rect.x - radius;
  else if (nearest === right) pos.x = rect.x + rect.w + radius;
  else if (nearest === top) pos.y = rect.y - radius;
  else pos.y = rect.y + rect.h + radius;
  return true;
}

/**
 * Keeps a circle wholly inside a rectangle, such as the floor inside the
 * walls. A rectangle too small for the circle holds it at its centre on that
 * axis. Returns whether the circle moved.
 */
export function keepCircleInRect(pos: Position, radius: number, rect: Rect): boolean {
  const x = clampOrCentre(pos.x, rect.x + radius, rect.x + rect.w - radius);
  const y = clampOrCentre(pos.y, rect.y + radius, rect.y + rect.h - radius);
  const moved = x !== pos.x || y !== pos.y;
  pos.x = x;
  pos.y = y;
  return moved;
}

/**
 * Whether a circle reaches into a rectangle at all, for bullets. Unlike
 * overlaps(), it takes plain numbers, so thousands of calls a step make no
 * garbage, and a centre on or inside the rectangle always counts.
 */
export function circleTouchesRect(x: number, y: number, radius: number, rect: Rect): boolean {
  const dx = x - clamp(x, rect.x, rect.x + rect.w);
  const dy = y - clamp(y, rect.y, rect.y + rect.h);
  if (dx === 0 && dy === 0) return true;
  return dx * dx + dy * dy < radius * radius;
}

/** Whether keepCircleInRect would leave the circle where it is. */
export function isCircleInRect(pos: Position, radius: number, rect: Rect): boolean {
  return (
    clampOrCentre(pos.x, rect.x + radius, rect.x + rect.w - radius) === pos.x &&
    clampOrCentre(pos.y, rect.y + radius, rect.y + rect.h - radius) === pos.y
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function clampOrCentre(value: number, min: number, max: number): number {
  return min <= max ? clamp(value, min, max) : (min + max) / 2;
}
