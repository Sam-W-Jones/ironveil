import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { isDown, offlineSlots, pipsLeft } from '../../src/sim/armour';
import { PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { queryBulletGrid } from '../../src/sim/grid';
import { NO_INPUT } from '../../src/sim/player';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { partOf, SLOT_NAMES } from '../../src/sim/build';
import { createWorld, isPlayerInvulnerable, statsOf, step, type World } from '../../src/sim/world';

/**
 * The starting armour: three pips from the core, a hit takes one and gives
 * 1 s of invulnerability, and once the mech goes down the room resets, here
 * after a 1 s pause. Written out so the tests keep checking them whatever
 * parts.json and tuning.ts say. The parts that go after the pips are tested
 * in partsHealth.test.ts.
 */
const makeWorld = (options: { stress?: number; invulnerable?: boolean } = {}): World => {
  const settings = structuredClone(tuning);
  settings.armour = { hitInvulnMs: 1000, resetDelayMs: 1000 };
  settings.player.hitboxRadius = 4;
  const world = createWorld({
    seed: 1,
    tuning: settings,
    content: loadBuiltInContent(),
    ...options,
  });
  partOf(world.content, world.startBuild.core, 'core').pips = 3;
  return world;
};

/** The legs fitted now. */
const legs = (world: World) => partOf(world.content, world.player.build.legs, 'legs');

/** Bullets in these tests are 5 px, so they reach the 4 px hitbox closer than 9 px. */
const RADIUS = 5;

/** Puts a still bullet `dx`, `dy` from the cockpit. */
const bulletAt = (world: World, dx: number, dy: number, damage = 1) =>
  spawnBullet(world.enemyBullets, world.player.x + dx, world.player.y + dy, 0, 0, RADIUS, {
    ...PLAIN_BULLET,
    damage,
  });

const pips = (world: World) => pipsLeft(world.player.armour, statsOf(world).armour);
const steps = (world: World, n: number, input = NO_INPUT) => {
  for (let i = 0; i < n; i++) step(world, input);
};

describe('a hit', () => {
  it('takes one pip, and the bullet is used up', () => {
    const world = makeWorld();
    bulletAt(world, 6, 0);
    step(world, NO_INPUT);
    expect(pips(world)).toBe(2);
    expect(world.enemyBullets.count).toBe(0);
  });

  it("takes as many pips as the bullet's damage", () => {
    const world = makeWorld();
    bulletAt(world, 0, 3, 2);
    step(world, NO_INPUT);
    expect(pips(world)).toBe(1);
  });

  it('needs the bullet to reach the hitbox, not just the body', () => {
    const world = makeWorld();
    // Inside the 14 px body, but 9.5 px from the cockpit.
    bulletAt(world, 9.5, 0);
    steps(world, 10);
    expect(pips(world)).toBe(3);
    expect(world.enemyBullets.count).toBe(1);
  });

  it('does not count a bullet that only touches the hitbox', () => {
    const touching = makeWorld();
    bulletAt(touching, 0, -9);
    step(touching, NO_INPUT);
    expect(pips(touching)).toBe(3);
    const reaching = makeWorld();
    bulletAt(reaching, 0, -8.99);
    step(reaching, NO_INPUT);
    expect(pips(reaching)).toBe(2);
  });

  it('counts once when several bullets reach the hitbox together', () => {
    const world = makeWorld();
    bulletAt(world, 3, 0);
    bulletAt(world, -3, 0);
    bulletAt(world, 0, 3);
    step(world, NO_INPUT);
    expect(pips(world)).toBe(2);
    expect(world.enemyBullets.count).toBe(2);
    // The grid was rebuilt after the hit used one up.
    const everywhere = Math.hypot(world.arena.width, world.arena.height);
    const found = new Int32Array(8);
    expect(queryBulletGrid(world.enemyGrid, world.enemyBullets, 0, 0, everywhere, found)).toBe(2);
  });

  it('lands from a bullet fast enough to jump the hitbox between two steps', () => {
    const world = makeWorld();
    // 60 px a step, from 30 px left of the cockpit to 30 px right of it.
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x - 30, y, 0, 60 * STEPS_PER_SECOND, RADIUS);
    // The same, 10 px lower, passes clear.
    spawnBullet(world.enemyBullets, x - 30, y + 10, 0, 60 * STEPS_PER_SECOND, RADIUS);
    step(world, NO_INPUT);
    expect(pips(world)).toBe(2);
    expect(world.enemyBullets.count).toBe(1);
    expect(world.enemyBullets.y[0]).toBe(y + 10);
  });
});

describe('invulnerability', () => {
  it('lets bullets pass for exactly 1 s after a hit', () => {
    const world = makeWorld();
    bulletAt(world, 0, 0);
    step(world, NO_INPUT);
    bulletAt(world, 0, 0);
    // The hit's step and the 59 after it make 60 steps, 1 s.
    for (let i = 1; i < 60; i++) {
      step(world, NO_INPUT);
      expect(isPlayerInvulnerable(world), `step ${i}`).toBe(true);
    }
    expect(pips(world)).toBe(2);
    expect(world.enemyBullets.count).toBe(1);
    step(world, NO_INPUT);
    expect(pips(world)).toBe(1);
    expect(world.enemyBullets.count).toBe(0);
  });

  it('lets bullets pass early in a dash', () => {
    const world = makeWorld();
    // A still bullet every 6 px along the dash, straight up from the start.
    for (let dy = 6; dy <= 140; dy += 6) bulletAt(world, 0, -dy);
    const count = world.enemyBullets.count;
    step(world, { ...NO_INPUT, dash: true });
    steps(world, 11);
    expect(pips(world)).toBe(3);
    expect(world.enemyBullets.count).toBe(count);
  });

  it('comes from the debug toggle too, which starts on only in stress mode', () => {
    const world = makeWorld();
    world.invulnerable = true;
    bulletAt(world, 0, 0);
    steps(world, 5);
    expect(pips(world)).toBe(3);
    expect(makeWorld().invulnerable).toBe(false);
    expect(makeWorld({ stress: 30 }).invulnerable).toBe(true);
    expect(makeWorld({ stress: 30, invulnerable: false }).invulnerable).toBe(false);
  });
});

describe('going down', () => {
  /** A world whose mech went down in its first step: its pips and parts were already gone. */
  const downed = () => {
    const world = makeWorld();
    const { armour, build } = world.player;
    armour.lost = 3;
    for (const slot of SLOT_NAMES) armour.offline[slot] = build[slot] !== null;
    bulletAt(world, 0, 0);
    step(world, NO_INPUT);
    return world;
  };

  it('puts the mech down: it cannot move, fire or be hit', () => {
    const world = downed();
    expect(isDown(world.player.armour)).toBe(true);
    expect(pips(world)).toBe(0);
    const { x, y } = world.player;
    bulletAt(world, 0, 0);
    steps(world, 30, { ...NO_INPUT, moveX: 1, fire: true, dash: true });
    expect([world.player.x, world.player.y]).toEqual([x, y]);
    expect([world.player.prevX, world.player.prevY]).toEqual([x, y]);
    expect(world.playerBullets.count).toBe(0);
    expect(world.enemyBullets.count).toBe(1);
    expect(isPlayerInvulnerable(world)).toBe(true);
  });

  it("resets the room 1 s later, keeping the panel's changes, the toggle and the step count", () => {
    const world = downed();
    // Changes made while down: the next room uses them.
    world.content.room.playerStart = { x: 200, y: 600 };
    world.tuning.dash.bufferMs = 50;
    legs(world).moveSpeed = 300;
    world.invulnerable = true;
    bulletAt(world, 200, 0);
    steps(world, 59);
    expect(isDown(world.player.armour)).toBe(true);
    const before = world.player;

    step(world, NO_INPUT);
    expect(world.tick).toBe(61);
    expect(world.player).not.toBe(before);
    expect(isDown(world.player.armour)).toBe(false);
    expect(pips(world)).toBe(3);
    expect(offlineSlots(world.player.armour)).toEqual([]);
    expect([world.player.x, world.player.y]).toEqual([200, 600]);
    expect(world.player.weapon.heat.value).toBe(0);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.playerBullets.count).toBe(0);
    expect(world.tuning.dash.bufferMs).toBe(50);
    expect(statsOf(world).player.moveSpeed).toBe(300);
    expect(world.invulnerable).toBe(true);
  });

  it('lets the fresh mech move in the step the room resets', () => {
    const world = downed();
    steps(world, 59);
    const start = world.content.room.playerStart;
    step(world, { ...NO_INPUT, moveX: 1 });
    expect(world.player.prevX).toBe(start.x);
    expect(world.player.x).toBeCloseTo(start.x + legs(world).moveSpeed / 60, 9);
  });

  it('keeps stress mode going after the reset, with all new bullets', () => {
    // Dense enough that the seven hits that down the mech, three pips and
    // three parts first, land within the 20 s.
    const world = makeWorld({ stress: 2000, invulnerable: false });
    let reset = false;
    for (let i = 0; i < 1200 && !reset; i++) {
      const wasDown = isDown(world.player.armour);
      step(world, NO_INPUT);
      reset = wasDown && !isDown(world.player.armour);
    }
    expect(reset).toBe(true);
    // Refilled in the reset step; a hit on the fresh mech can use one up.
    const bullets = world.enemyBullets;
    expect(bullets.count).toBeGreaterThanOrEqual(1999);
    for (let i = 0; i < bullets.count; i++) {
      expect([bullets.prevX[i], bullets.prevY[i]]).toEqual([bullets.x[i], bullets.y[i]]);
    }
  });
});
