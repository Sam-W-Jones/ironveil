import { describe, expect, it } from 'vitest';
import { PLAIN_BULLET, spawnBullet, type BulletStore } from '../../src/sim/bullets';
import { createEnemy } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { dropPart } from '../../src/sim/salvage';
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
    expect(world.tally.killsOf).toEqual({ husk: 1 });
  });

  it('counts the shots of each arm apart, and both together', () => {
    const world = makeWorld(1, 0);
    world.player.build.rightArm = 'scattergun';
    for (let i = 0; i < 60; i++) step(world, fireAt(640, 100));
    // The autocannon fires 8 a second and the scattergun 2.
    expect(world.tally.armShots).toEqual({ leftArm: 8, rightArm: 2, head: 0, back: 0 });
    expect(world.tally.shots).toBe(10);
  });

  it('counts a hit that takes a part offline, and not one that takes a pip', () => {
    const world = makeWorld(1, 0);
    world.tuning.armour.hitInvulnMs = 0;
    const hit = (): void => {
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x, y, 0, 0, 5, { ...PLAIN_BULLET });
      step(world, NO_INPUT);
    };
    // Three pips, then the parts.
    for (let i = 0; i < 3; i++) hit();
    expect(world.tally).toMatchObject({ playerHits: 3, partsLost: 0 });
    hit();
    hit();
    expect(world.tally).toMatchObject({ playerHits: 5, partsLost: 2 });
  });

  it('counts a fitted part once it has slid on, and nothing for leaving', () => {
    const world = makeWorld(1, 0);
    dropPart(world.floor, 'scanner', world.player, false, world.tuning.salvage);
    step(world, { ...NO_INPUT, interact: true });
    step(world, { ...NO_INPUT, leave: true });
    while (world.refit) step(world, NO_INPUT);
    expect(world.tally.partsFitted).toBe(0);
    expect(world.tally.fitsOf).toEqual({});
    step(world, { ...NO_INPUT, interact: true });
    step(world, { ...NO_INPUT, confirm: true });
    expect(world.tally.partsFitted).toBe(1);
    // Nothing more is counted while the bay stays open, or closes.
    step(world, { ...NO_INPUT, confirm: true });
    step(world, { ...NO_INPUT, leave: true });
    while (world.refit) step(world, NO_INPUT);
    expect(world.tally.partsFitted).toBe(1);
    expect(world.tally.fitsOf).toEqual({ scanner: 1 });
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
