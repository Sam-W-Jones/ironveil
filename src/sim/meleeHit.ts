import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import type { Enemy } from './enemy';
import { harm, stopsFrom } from './enemyHits';
import { gainGuard } from './guard';
import { hitScale } from './hitScale';
import { stagger } from './stagger';
import type { GunSettings } from './weapon';
import type { World } from './world';

/** What every melee arm's hit does besides its damage: it gives guard, and staggers what is small. */

/** How a hit differs from a plain one. */
export interface HitExtras {
  /** What comes of guard: a share of a segment. Left out, one hit's worth. Null for a blow you did not strike yourself, which does not hold up what you have either. */
  readonly guard?: number | null;
  /** For how many times as long it staggers. */
  readonly staggers?: number;
  /** How many times the damage it then takes from everything. */
  readonly frail?: number;
}

/** Of all that one blow strikes, only the first gives guard, so a crowd is worth no more of it than one enemy is. */
export const guardOnce = (first: boolean): HitExtras => (first ? {} : { guard: 0 });

/** A melee hit has landed on an enemy. An offline arm's gives nothing. */
export function landed(
  world: World,
  arm: GunSettings,
  enemy: Enemy,
  stats: MechStats,
  { guard, staggers = 1, frail = 1 }: HitExtras = {},
): void {
  if (!arm.guards) return;
  stagger(enemy, world.tuning.stagger.ms * staggers, frail);
  if (guard === null) return;
  gainGuard(world, (guard ?? 1 / world.tuning.guard.hits) * arm.guards, stats);
}

/**
 * Hurts an enemy with a melee arm, as hard as the mech hits now: hitScale.ts,
 * which no caller applies itself. A plate between it and `from` stops the blow;
 * with no `from` nothing does. Returns whether it landed.
 */
export function meleeHit(
  world: World,
  arm: GunSettings,
  enemy: Enemy,
  damage: number,
  from: Point | null,
  stats: MechStats,
  extras: HitExtras = {},
): boolean {
  if (from && stopsFrom(enemy, from)) {
    enemy.sincePlateHit = 0;
    world.tally.plateHits += 1;
    return false;
  }
  harm(enemy, damage * hitScale(world.player, stats), false, world.enemies);
  world.tally.enemyHits += 1;
  landed(world, arm, enemy, stats, extras);
  return true;
}
