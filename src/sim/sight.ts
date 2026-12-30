import type { Tuning } from '../config/tuning';
import type { Point, Rect } from '../data/schemas';
import type { Arena } from './arena';
import { touchesSolid } from './bullets';
import { isTarget, type Enemy } from './enemy';

/**
 * What stands in the way: whether something round could go straight from one
 * place to another, and how far it could go before a wall or cover stops it.
 */

/** How closely clearRun looks along its way, in pixels. */
const RUN_STEP = 4;

/** Whether a circle of `radius` could go straight from one point to the other and meet no cover. */
export function isClear(from: Point, to: Point, radius: number, arena: Arena): boolean {
  const { cover } = arena;
  for (let i = 0; i < cover.length; i++) {
    if (passesNear(from.x, from.y, to.x, to.y, cover[i], radius)) return false;
  }
  return true;
}

/**
 * How far a circle of `radius` can go from a point at `angle` before it
 * meets a wall or cover, up to `most`. A body may touch what it stands
 * beside, so it counts as a hair smaller than it is.
 */
export function clearRun(
  from: Point,
  angle: number,
  radius: number,
  most: number,
  arena: Arena,
): number {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const slim = Math.max(0, radius - 0.5);
  for (let at = RUN_STEP; ; at += RUN_STEP) {
    const reach = Math.min(at, most);
    if (touchesSolid(from.x + cos * reach, from.y + sin * reach, slim, arena)) {
      return Math.max(0, at - RUN_STEP);
    }
    if (reach >= most) return most;
  }
}

/**
 * The nearest enemy whose edge is within `range` of a point and that a shot
 * `radius` wide could reach from there. Of two as near, the older. Null when
 * there is none.
 */
export function nearestInSight(
  enemies: readonly Enemy[],
  from: Point,
  range: number,
  radius: number,
  arena: Arena,
  settings: Tuning['enemies'],
): Enemy | null {
  let nearest: Enemy | null = null;
  let best = range;
  for (const enemy of enemies) {
    if (!isTarget(enemy, settings)) continue;
    const gap = Math.hypot(enemy.x - from.x, enemy.y - from.y) - enemy.def.radius;
    if (gap > best || (gap === best && nearest) || !isClear(from, enemy, radius, arena)) continue;
    nearest = enemy;
    best = gap;
  }
  return nearest;
}

/** Whether the straight way from (ax, ay) to (bx, by) comes closer than `radius` to a rectangle. */
function passesNear(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rect: Rect,
  radius: number,
): boolean {
  const { x, y, w, h } = rect;
  // Most blocks are nowhere near, so the cheap test comes first.
  if (Math.max(ax, bx) <= x - radius || Math.min(ax, bx) >= x + w + radius) return false;
  if (Math.max(ay, by) <= y - radius || Math.min(ay, by) >= y + h + radius) return false;
  if (crosses(ax, ay, bx, by, rect)) return true;
  // Apart, so they are nearest at an end of the way or a corner of the block.
  const near = radius * radius;
  return (
    squaredToRect(ax, ay, rect) < near ||
    squaredToRect(bx, by, rect) < near ||
    squaredToWay(x, y, ax, ay, bx, by) < near ||
    squaredToWay(x + w, y, ax, ay, bx, by) < near ||
    squaredToWay(x, y + h, ax, ay, bx, by) < near ||
    squaredToWay(x + w, y + h, ax, ay, bx, by) < near
  );
}

/** Whether the way enters the rectangle at all: the part of it between each pair of sides overlaps. */
function crosses(ax: number, ay: number, bx: number, by: number, rect: Rect): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  let enter = 0;
  let leave = 1;
  for (let axis = 0; axis < 2; axis++) {
    const start = axis === 0 ? ax : ay;
    const move = axis === 0 ? dx : dy;
    const low = axis === 0 ? rect.x : rect.y;
    const high = low + (axis === 0 ? rect.w : rect.h);
    if (move === 0) {
      if (start < low || start > high) return false;
      continue;
    }
    const one = (low - start) / move;
    const two = (high - start) / move;
    enter = Math.max(enter, Math.min(one, two));
    leave = Math.min(leave, Math.max(one, two));
  }
  return enter <= leave;
}

function squaredToRect(px: number, py: number, { x, y, w, h }: Rect): number {
  const dx = px - Math.min(Math.max(px, x), x + w);
  const dy = py - Math.min(Math.max(py, y), y + h);
  return dx * dx + dy * dy;
}

/** The squared distance from a point to the way from (ax, ay) to (bx, by). */
function squaredToWay(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  const ox = ax + dx * t - px;
  const oy = ay + dy * t - py;
  return ox * ox + oy * oy;
}
