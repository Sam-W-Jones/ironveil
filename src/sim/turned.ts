import { isPhantom, removeBullet, setMaker, spawnBullet, type BulletStore } from './bullets';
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

/** Whose bullets they are from then on, so that the stage can show them as what they are. */
export const TURNED = 'turned';

/** Takes enemy bullet i out of their store, as removeBullet does, and sends it off as yours at `angle`. */
export function turnBullet(world: World, i: number, angle: number): void {
  const { enemyBullets: theirs } = world;
  if (!isPhantom(theirs, i)) {
    const { x, y } = theirs;
    giveBack(world, takeIn(theirs, i), x[i], y[i], angle);
  }
  removeBullet(theirs, i);
}

/** What is kept of an enemy bullet by a part that holds it before it gives it back. */
export interface Taken {
  readonly damage: number;
  readonly radius: number;
  /** In pixels a second. */
  readonly speed: number;
  readonly hollow: boolean;
}

/** What to keep of bullet i. It stays in its store: the caller takes it out. */
export const takeIn = (store: BulletStore, i: number): Taken => ({
  damage: store.damage[i],
  radius: store.radius[i],
  speed: Math.hypot(store.vx[i], store.vy[i]) * STEPS_PER_SECOND,
  hollow: store.hollow[i] === 1,
});

/** Sends one that was kept off as yours, from (x, y) at `angle`. */
export function giveBack(world: World, taken: Taken, x: number, y: number, angle: number): void {
  const { playerBullets: yours, tuning, tally } = world;
  const { damage, speedScale, minSpeed } = tuning.turned;
  const speed = Math.max(minSpeed, taken.speed * speedScale);
  const traits = {
    damage: damage * taken.damage,
    range: Infinity,
    pierce: 0,
    hollow: taken.hollow,
  };
  // One may be turned while an arm is firing, whose own the next have to be.
  const firing = yours.maker;
  setMaker(yours, TURNED);
  // With no room left among yours it is only stopped.
  if (spawnBullet(yours, x, y, angle, speed, taken.radius, traits)) tally.turned += 1;
  yours.maker = firing;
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
