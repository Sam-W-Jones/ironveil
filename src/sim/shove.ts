import type { Point } from '../data/schemas';

/**
 * A push (Phase 12), such as an arm's kick, which throws you back, and a
 * dash's landing, which throws enemies: so many pixels one way, taken over a
 * few steps rather than in one jump. Pushes add up.
 */
export interface Shove {
  /** How far there is left to go. */
  x: number;
  y: number;
}

/** What is left of a push is over once it is less than this, in pixels. */
const DONE = 0.25;

export const createShove = (): Shove => ({ x: 0, y: 0 });

/** Adds a push of so many pixels at `angle`. */
export function addShove(shove: Shove, angle: number, px: number): void {
  shove.x += Math.cos(angle) * px;
  shove.y += Math.sin(angle) * px;
}

/** Drops whatever is left of a push. */
export function dropShove(shove: Shove): void {
  shove.x = 0;
  shove.y = 0;
}

/** Takes one step of a push out of it: `share` of what is left. Null when there is none. */
export function takeShove(shove: Shove, share: number): Point | null {
  const { x, y } = shove;
  if (x === 0 && y === 0) return null;
  const part = Math.hypot(x, y) < DONE ? 1 : share;
  shove.x -= x * part;
  shove.y -= y * part;
  return { x: x * part, y: y * part };
}
