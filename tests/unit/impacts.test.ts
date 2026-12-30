import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { PLAIN_BULLET, spawnBullet, type BulletStore } from '../../src/sim/bullets';
import { MOST_IMPACTS } from '../../src/sim/impacts';
import { NO_INPUT } from '../../src/sim/player';
import { createWorld, step, type World } from '../../src/sim/world';

const content = loadBuiltInContent();
const start = (): World => createWorld({ tuning: defaultTuning(), content, seed: 1 });

/** Puts a bullet just inside the west wall, on its way into it. */
function atTheWall(world: World, store: BulletStore, y = 200): void {
  const { x } = world.arena.floor;
  spawnBullet(store, x + 9, y, Math.PI, 480, 4);
}

describe('where shots strike something solid', () => {
  it('is noted for both sides, with the way the shot was going', () => {
    const world = start();
    atTheWall(world, world.playerBullets);
    atTheWall(world, world.enemyBullets, 300);
    step(world, NO_INPUT);
    expect(world.impacts).toEqual([
      expect.objectContaining({
        y: 200,
        angle: expect.closeTo(Math.PI, 5) as number,
        side: 'player',
      }),
      expect.objectContaining({
        y: 300,
        angle: expect.closeTo(Math.PI, 5) as number,
        side: 'enemy',
      }),
    ]);
  });

  it('is kept for a slow frame to see, then forgotten', () => {
    const world = start();
    atTheWall(world, world.playerBullets);
    step(world, NO_INPUT);
    for (let i = 0; i < 4; i++) step(world, NO_INPUT);
    expect(world.impacts).toHaveLength(1);
    for (let i = 0; i < 4; i++) step(world, NO_INPUT);
    expect(world.impacts).toHaveLength(0);
  });

  it('is not noted for a phantom, nor for one that only ran out of range', () => {
    const world = start();
    atTheWall(world, world.enemyBullets);
    world.enemyBullets.phantom[0] = 1;
    spawnBullet(world.playerBullets, 400, 200, 0, 300, 4, { ...PLAIN_BULLET, range: 5 });
    for (let i = 0; i < 4; i++) step(world, NO_INPUT);
    expect(world.enemyBullets.count + world.playerBullets.count).toBe(0);
    expect(world.impacts).toHaveLength(0);
  });

  it('never notes more than a frame can show', () => {
    const world = start();
    for (let i = 0; i < MOST_IMPACTS * 2; i++) atTheWall(world, world.enemyBullets, 100 + i * 4);
    step(world, NO_INPUT);
    expect(world.impacts).toHaveLength(MOST_IMPACTS);
  });
});
