import type { MechStats } from './build';
import { setMaker, stepBullets } from './bullets';
import { fireBurst, fireBursts } from './bursts';
import { isTarget, type Enemy } from './enemy';
import { hurtNear } from './enemyHits';
import { noteImpact } from './impacts';
import { phantomsOf } from './phantoms';
import { isLanding, stepShells, type Shell } from './shells';
import { enemyPace } from './stillness';
import type { World } from './world';

/**
 * Everything both sides have in the air, for one step: the bullets fly and
 * home, those that ended since the last step burst, and the shells come
 * down. A landing shell hurts enemies here. One that lands on you is dealt
 * with among the step's other hits, in world.ts. A stillness slows what the
 * enemies have in the air, and your exposure doubles some of its bursts.
 */
export function stepBallistics(world: World, stats: MechStats): void {
  const { playerBullets, enemyBullets, shells, enemies, player, arena, tuning, tally, rng } = world;
  const foes = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
  const you = [player];
  const pace = enemyPace(player.still, stats.stillness);
  const phantoms = phantomsOf(world, stats.exposure);
  stepBullets(playerBullets, arena, foes, 1, (store, i) => noteImpact(world, 'player', store, i));
  stepBullets(enemyBullets, arena, you, pace, (store, i) => noteImpact(world, 'enemy', store, i));
  fireBursts(playerBullets, foes, arena, rng);
  fireBursts(enemyBullets, you, arena, rng, phantoms);
  stepShells(shells, pace);
  for (const shell of shells) {
    if (!isLanding(shell)) continue;
    const { side, x1, y1, damage, burst, maker } = shell;
    const yours = side === 'player';
    tally.shellLandings += 1;
    if (yours) tally.enemyHits += hurtNear(foes, x1, y1, shell.radius, damage, shell.pierces);
    if (burst === null) continue;
    const heading = Math.atan2(y1 - shell.y0, x1 - shell.x0);
    if (yours) fireBurst(playerBullets, burst, x1, y1, heading, foes, arena, rng);
    else {
      setMaker(enemyBullets, maker);
      fireBurst(enemyBullets, burst, x1, y1, heading, you, arena, rng, phantoms);
      setMaker(enemyBullets, null);
    }
  }
}

/** Fires what a volatile elite, or one with such a trait among two, leaves where it dies. */
export function lastBurst(
  world: World,
  { def, traits, x, y, facing }: Enemy,
  { exposure }: MechStats,
): void {
  const bursts = traits.flatMap(({ burst }) => burst ?? []);
  if (bursts.length === 0) return;
  const { enemyBullets, player, arena, rng } = world;
  const phantoms = phantomsOf(world, exposure);
  // What a volatile elite leaves is its own.
  setMaker(enemyBullets, def.id);
  for (const burst of bursts) {
    fireBurst(enemyBullets, burst, x, y, facing, [player], arena, rng, phantoms);
  }
  setMaker(enemyBullets, null);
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
