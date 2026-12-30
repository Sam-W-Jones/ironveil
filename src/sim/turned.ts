import { isPhantom, removeBullet, spawnBullet } from './bullets';
import { STEPS_PER_SECOND } from './time';
import type { World } from './world';

/**
 * Enemy bullets that become yours (Phase 12), whatever turns them: a blade, a
 * shield or a pulse whose part says it `turns` them. Each flies on from where
 * it was as a plain bullet of yours, as large as it was, so many times as fast,
 * and does so much for each pip it would have taken: see `turned` in
 * partTuning.ts. It has no burst, homing or range any more, though a hollow one
 * stays hollow. A phantom is nobody's to turn, and is only gone.
 */

/** Takes enemy bullet i out of their store, as removeBullet does, and sends it off as yours at `angle`. */
export function turnBullet(world: World, i: number, angle: number): void {
  const { enemyBullets: theirs, playerBullets: yours, tuning, tally } = world;
  if (!isPhantom(theirs, i)) {
    const { damage, speedScale, minSpeed } = tuning.turned;
    const speed = Math.hypot(theirs.vx[i], theirs.vy[i]) * STEPS_PER_SECOND * speedScale;
    const traits = {
      damage: damage * theirs.damage[i],
      range: Infinity,
      pierce: 0,
      hollow: theirs.hollow[i] === 1,
    };
    const { x, y, radius } = theirs;
    // With no room left among yours it is only stopped.
    if (spawnBullet(yours, x[i], y[i], angle, Math.max(minSpeed, speed), radius[i], traits)) {
      tally.turned += 1;
    }
  }
  removeBullet(theirs, i);
}

/** Sends it back the way it came, or straight away from you if it lay still. */
export function turnBack(world: World, i: number): void {
  const { vx, vy } = world.enemyBullets;
  if (vx[i] === 0 && vy[i] === 0) turnOutward(world, i);
  else turnBullet(world, i, Math.atan2(-vy[i], -vx[i]));
}

/** Sends it straight away from you. */
export function turnOutward(world: World, i: number): void {
  const { player, enemyBullets } = world;
  turnBullet(world, i, Math.atan2(enemyBullets.y[i] - player.y, enemyBullets.x[i] - player.x));
}
