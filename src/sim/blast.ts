import type { Point } from '../data/schemas';
import { isTarget } from './enemy';
import { hurtNear } from './enemyHits';
import { shoveEnemy } from './enemyShove';
import { MAX_BLASTS } from './limits';
import { clearBullets } from './pulse';
import type { World } from './world';

/**
 * A blow at a place (Phase 12), as a part may make: it clears the enemy bullets
 * round it as a pulse does, hurts the enemies there and throws them back. It
 * is in the step's other hurts, so what it kills pays out with them.
 */
export interface BlastSettings {
  /** Pixels from the centre. */
  readonly radius: number;
  /** 0 hurts none. */
  readonly damage: number;
  /** How far it throws them, in pixels. */
  readonly shove: number;
}

/** A blow that has just fallen, for the stage to ring. */
export interface Blast {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Where what gave it to you was, for the stage to show it coming. */
  readonly from?: Point;
  /** Steps since: 0 in the step it fell. */
  age: number;
}

/** Strikes at `at`. Returns how many enemies it hurt. */
export function blastAt(world: World, at: Point, { radius, damage, shove }: BlastSettings): number {
  const { enemies, enemyBullets, tuning } = world;
  clearBullets(enemyBullets, at.x, at.y, radius);
  const near = enemies.filter(
    (enemy) =>
      isTarget(enemy, tuning.enemies) &&
      Math.hypot(enemy.x - at.x, enemy.y - at.y) < radius + enemy.def.radius,
  );
  for (const enemy of near) shoveEnemy(enemy, Math.atan2(enemy.y - at.y, enemy.x - at.x), shove);
  showRing(world, at, radius);
  world.tally.blasts += 1;
  return hurtNear(near, at.x, at.y, radius, damage);
}

/** Rings a place for the stage, as a part shows what it has done there. It hurts nothing. */
export function showRing({ blasts, tally }: World, at: Point, radius: number, from?: Point): void {
  tally.rings += 1;
  if (blasts.length >= MAX_BLASTS) blasts.shift();
  blasts.push({
    x: at.x,
    y: at.y,
    radius,
    age: 0,
    ...(from && { from: { x: from.x, y: from.y } }),
  });
}

/** Ages the rings, and takes away those the stage has long shown. */
export function ageBlasts({ blasts }: World, keepSteps: number): void {
  let kept = 0;
  for (const blast of blasts) {
    blast.age += 1;
    if (blast.age > keepSteps) continue;
    blasts[kept] = blast;
    kept += 1;
  }
  blasts.length = kept;
}
