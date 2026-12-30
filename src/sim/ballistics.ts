import { stepBullets } from './bullets';
import { fireBurst, fireBursts } from './bursts';
import { isTarget, type Enemy } from './enemy';
import { hurtNear } from './enemyHits';
import { isLanding, stepShells, type Shell } from './shells';
import type { World } from './world';

/**
 * Everything both sides have in the air, for one step: the bullets fly and
 * home, those that ended since the last step burst, and the shells come
 * down. A landing shell hurts enemies here. One that lands on you is dealt
 * with among the step's other hits, in world.ts.
 */
export function stepBallistics(world: World): void {
  const { playerBullets, enemyBullets, shells, enemies, player, arena, tuning, tally, rng } = world;
  const foes = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
  const you = [player];
  stepBullets(playerBullets, arena, foes);
  stepBullets(enemyBullets, arena, you);
  fireBursts(playerBullets, foes, arena, rng);
  fireBursts(enemyBullets, you, arena, rng);
  stepShells(shells);
  for (const shell of shells) {
    if (!isLanding(shell)) continue;
    const { side, x1, y1, damage, burst } = shell;
    const yours = side === 'player';
    tally.shellLandings += 1;
    if (yours) tally.enemyHits += hurtNear(foes, x1, y1, shell.radius, damage, shell.pierces);
    if (burst === null) continue;
    const heading = Math.atan2(y1 - shell.y0, x1 - shell.x0);
    const bullets = yours ? playerBullets : enemyBullets;
    fireBurst(bullets, burst, x1, y1, heading, yours ? foes : you, arena, rng);
  }
}

/** Fires what a volatile elite leaves where it dies. */
export function lastBurst(world: World, { trait, x, y, facing }: Enemy): void {
  if (!trait?.burst) return;
  const { enemyBullets, player, arena, rng } = world;
  fireBurst(enemyBullets, trait.burst, x, y, facing, [player], arena, rng);
}

/** An enemy shell landing on you in this step, or undefined. `radius` is your hitbox's. */
export function shellOnPlayer({ shells, player }: World, radius: number): Shell | undefined {
  return shells.find(
    (shell) =>
      shell.side === 'enemy' &&
      shell.damage > 0 &&
      isLanding(shell) &&
      Math.hypot(shell.x1 - player.x, shell.y1 - player.y) < shell.radius + radius,
  );
}
