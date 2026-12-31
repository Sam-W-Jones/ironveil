import type { Tuning } from '../config/tuning';
import type { Arena } from './arena';
import { isLocked } from './attacks';
import { noteBlow } from './blows';
import { isTarget, type Enemy } from './enemy';
import { harm } from './enemyHits';
import { push } from './enemyMoves';
import { addShove, dropShove, takeShove } from './shove';
import { stagger } from './stagger';
import type { World } from './world';

/** Throwing enemies about (Phase 12), as the end of a dash does: see shove.ts. */

/** Whether nothing you do moves it: a boss, either of a pair, and one that never leaves its place. */
export const isAnchored = ({ def, pair }: Enemy): boolean =>
  def.rank === 'boss' || pair !== null || def.move.kind === 'stand';

/** Throws an enemy so many pixels at `angle`, unless it is one that does not move. */
export function shoveEnemy(enemy: Enemy, angle: number, px: number): void {
  if (px > 0 && !isAnchored(enemy)) addShove(enemy.shove, angle, px);
}

/** Throws it, and has a wall or cover it is thrown against do so much to it, once. */
export function throwEnemy(enemy: Enemy, angle: number, px: number, slam: number): void {
  if (px <= 0 || isAnchored(enemy)) return;
  shoveEnemy(enemy, angle, px);
  enemy.slam = slam;
}

/** Drags an enemy by (dx, dy) in this step, with the same two that stay: one that does not move, and one that has shown where it will strike. */
export function pullEnemy(enemy: Enemy, dx: number, dy: number, arena: Arena): void {
  if (!isAnchored(enemy) && !enemy.charge && !isLocked(enemy)) push(enemy, dx, dy, arena);
}

/**
 * Moves an enemy by one step of what it has been thrown. One that is charging
 * or has locked its aim stays where it is, so that what it has shown is true.
 * What it is thrown against does its harm later in the step: see settleSlams.
 */
export function stepShove(enemy: Enemy, arena: Arena, { share }: Tuning['shove']): void {
  if (enemy.charge || isLocked(enemy)) dropShove(enemy.shove);
  const way = takeShove(enemy.shove, share);
  if (!way) enemy.slam = 0;
  else if (push(enemy, way.x, way.y, arena) && enemy.slam > 0) enemy.slammed = true;
}

/** Hurts and staggers what was thrown against something solid in this step. Returns how many. */
export function settleSlams(world: World): number {
  let slams = 0;
  for (const enemy of world.enemies) {
    if (!enemy.slammed) continue;
    const { slam } = enemy;
    enemy.slammed = false;
    enemy.slam = 0;
    dropShove(enemy.shove);
    if (!isTarget(enemy, world.tuning.enemies)) continue;
    harm(enemy, slam, false, world.enemies);
    stagger(enemy, world.tuning.stagger.ms);
    noteBlow(world, 'slam', enemy, enemy.def.radius);
    world.tally.slams += 1;
    slams += 1;
  }
  return slams;
}
