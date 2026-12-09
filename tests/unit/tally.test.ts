import { describe, expect, it } from 'vitest';
import type { BulletStore } from '../../src/sim/bullets';
import { createEnemy } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { resetRoom, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

const fireAt = (x: number, y: number): PlayerInput => ({
  ...NO_INPUT,
  aimAt: { x, y },
  fire: true,
});

/** Whether the last step fired any bullets into the store: only those have not moved yet. */
function fired(bullets: BulletStore): boolean {
  for (let i = 0; i < bullets.count; i++) {
    if (bullets.x[i] === bullets.prevX[i] && bullets.y[i] === bullets.prevY[i]) return true;
  }
  return false;
}

/** A quiet room with one Husk at (400, 580), active at once, 240 px from you. */
function withHusk(): World {
  const world = makeWorld(1, 0);
  world.tuning.enemies.warmupMs = 0;
  const husk = createEnemy(0, world.content.enemies.get('husk')!, { x: 400, y: 580 }, 0, world.rng);
  world.enemies.push(husk);
  return world;
}

describe('the tally', () => {
  it('counts each shot of your gun', () => {
    const world = makeWorld(1, 0);
    let volleys = 0;
    for (let i = 0; i < 60; i++) {
      step(world, fireAt(640, 100));
      if (fired(world.playerBullets)) volleys += 1;
    }
    // 8 a second, starting at once.
    expect(volleys).toBe(8);
    expect(world.tally.shots).toBe(8);
  });

  it("counts each volley of the enemies' guns: a burst as three, a ring as one", () => {
    const world = withHusk();
    world.invulnerable = true;
    let volleys = 0;
    for (let i = 0; i < 400; i++) {
      step(world, NO_INPUT);
      if (fired(world.enemyBullets)) volleys += 1;
    }
    expect(volleys).toBeGreaterThanOrEqual(4);
    expect(world.tally.enemyVolleys).toBe(volleys);
  });

  it('counts each of your hits on an enemy, and each kill', () => {
    const world = withHusk();
    world.invulnerable = true;
    const health = world.enemies[0]!.def.health;
    for (let i = 0; i < 300 && world.enemies.length > 0; i++) step(world, fireAt(400, 580));
    expect(world.enemies).toEqual([]);
    expect(world.tally.enemyHits).toBe(health);
    expect(world.tally.kills).toBe(1);
  });

  it('counts each hit on you, and carries on through a room reset', () => {
    const world = makeWorld(2);
    for (let i = 0; i < 6000 && world.player.armour.lost < 2; i++) step(world, NO_INPUT);
    expect(world.player.armour.lost).toBe(2);
    expect(world.tally.playerHits).toBe(2);
    resetRoom(world);
    expect(world.tally.playerHits).toBe(2);
  });
});
