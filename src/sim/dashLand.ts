import type { MechStats } from './build';
import { isDashEnding } from './dash';
import { hurtNear } from './enemyHits';
import { isTarget } from './enemy';
import { shoveEnemy } from './enemyShove';
import { hitScale } from './hitScale';
import { clearBullets } from './pulse';
import type { World } from './world';

/**
 * A dash that ends in a blow (Phase 12: a dash's `land`): in the step it ends,
 * wherever that is, it clears the enemy bullets round the mech as a pulse
 * does, hurts the enemies there and throws them back.
 */
export interface LandSettings {
  /** How far from the mech's centre it reaches, in pixels. */
  readonly radius: number;
  /** What each enemy in it loses. 0 hurts none. */
  readonly damage: number;
  /** How far it throws them, in pixels. */
  readonly shove: number;
}

/** Lands a dash that ends in this step. Returns how many enemies it hurt. */
export function landDash(world: World, stats: MechStats): number {
  const { land } = stats.dash;
  const { player, enemies, enemyBullets, tuning, tally } = world;
  if (!land || !isDashEnding(player.dash, stats.dash)) return 0;
  const { x, y } = player;
  const { radius, damage, shove } = land;
  clearBullets(enemyBullets, x, y, radius);
  const near = enemies.filter(
    (enemy) =>
      isTarget(enemy, tuning.enemies) &&
      Math.hypot(enemy.x - x, enemy.y - y) < radius + enemy.def.radius,
  );
  for (const enemy of near) shoveEnemy(enemy, Math.atan2(enemy.y - y, enemy.x - x), shove);
  tally.dashLandings += 1;
  return hurtNear(near, x, y, radius, damage * hitScale(player, stats));
}
