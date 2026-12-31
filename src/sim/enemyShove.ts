import type { Tuning } from '../config/tuning';
import type { Arena } from './arena';
import { isLocked } from './attacks';
import type { Enemy } from './enemy';
import { push } from './enemyMoves';
import { addShove, dropShove, takeShove } from './shove';

/** Throwing enemies about (Phase 12), as the end of a dash does: see shove.ts. */

/** Whether nothing you do moves it: a boss, either of a pair, and one that never leaves its place. */
export const isAnchored = ({ def, pair }: Enemy): boolean =>
  def.rank === 'boss' || pair !== null || def.move.kind === 'stand';

/** Throws an enemy so many pixels at `angle`, unless it is one that does not move. */
export function shoveEnemy(enemy: Enemy, angle: number, px: number): void {
  if (px > 0 && !isAnchored(enemy)) addShove(enemy.shove, angle, px);
}

/** Drags an enemy by (dx, dy) in this step, with the same two that stay: one that does not move, and one that has shown where it will strike. */
export function pullEnemy(enemy: Enemy, dx: number, dy: number, arena: Arena): void {
  if (!isAnchored(enemy) && !enemy.charge && !isLocked(enemy)) push(enemy, dx, dy, arena);
}

/**
 * Moves an enemy by one step of what it has been thrown. One that is charging
 * or has locked its aim stays where it is, so that what it has shown is true.
 */
export function stepShove(enemy: Enemy, arena: Arena, { share }: Tuning['shove']): void {
  if (enemy.charge || isLocked(enemy)) dropShove(enemy.shove);
  const way = takeShove(enemy.shove, share);
  if (way) push(enemy, way.x, way.y, arena);
}
