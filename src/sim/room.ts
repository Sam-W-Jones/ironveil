import { layOut } from './crates';
import { clearStore, type BulletStore } from './bullets';
import { clearField } from './gear';
import { buildBulletGrid, createBulletGrid } from './grid';
import { MAX_ENEMY_BULLETS } from './limits';
import { restMelee } from './melee';
import { clearSpawner } from './spawning';
import { leaveRoom } from './strange';
import type { World } from './world';

/** What a room reset, a door and the debug panel all do to the room the world is in. */

/**
 * Rebuilds the arena from the current room's data: after the debug panel
 * changed it, or for the next room. The bullet grid grows to cover the
 * largest room so far, so going back and forth makes no new ones.
 */
export function rebuildArena(world: World): void {
  layOut(world);
  const { width, height } = world.arena;
  const { cols, rows, cellSize } = world.enemyGrid;
  if (cols * cellSize < width || rows * cellSize < height) {
    world.enemyGrid = createBulletGrid(
      Math.max(cols * cellSize, width),
      Math.max(rows * cellSize, height),
      MAX_ENEMY_BULLETS,
    );
    buildBulletGrid(world.enemyGrid, world.enemyBullets);
  }
}

/** Takes every enemy, every bullet of both sides, and what a dash has left behind out of the room. What lies on the floor stays. */
export function emptyRoom(world: World): void {
  world.enemies.length = 0;
  clearSpawner(world.spawner);
  world.fires.length = 0;
  world.decoys.length = 0;
  world.smoke.length = 0;
  world.player.gear.dashes.length = 0;
  restMelee(world.player);
  world.sinks.length = 0;
  leaveRoom(world.player.strange);
  clearAllBullets(world);
}

/** Every bullet, phantom and shell of both sides vanishes, and so do the echoes still to come. */
export function clearAllBullets(world: World): void {
  clearStore(world.enemyBullets);
  clearStore(world.playerBullets);
  world.shells.length = 0;
  world.echoes.length = 0;
  world.grazes.length = 0;
  world.impacts.length = 0;
  world.blows.length = 0;
  clearField(world.field);
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
}

/**
 * Ends the last step's movement where it is, for when the world is about to
 * wait. The game draws between a thing's last two places, so without this
 * everything would tremble while it stood still.
 */
export function holdStill(world: World): void {
  const { player, enemies } = world;
  player.prevX = player.x;
  player.prevY = player.y;
  for (const enemy of enemies) {
    enemy.prevX = enemy.x;
    enemy.prevY = enemy.y;
  }
  for (const shell of world.shells) shell.prevAge = shell.age;
  holdBullets(world.enemyBullets);
  holdBullets(world.playerBullets);
}

function holdBullets(bullets: BulletStore): void {
  bullets.prevX.set(bullets.x.subarray(0, bullets.count));
  bullets.prevY.set(bullets.y.subarray(0, bullets.count));
}
