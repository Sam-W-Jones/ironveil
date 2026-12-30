import { describe, expect, it } from 'vitest';
import { isDown, takeHit } from '../../src/sim/armour';
import { fitPart, SLOT_NAMES } from '../../src/sim/build';
import { createBulletStore, spawnBullet } from '../../src/sim/bullets';
import { NO_INPUT } from '../../src/sim/player';
import { clearBullets, createPulse, pulseCharge, stepPulse } from '../../src/sim/pulse';
import { statsOf, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** 6000 ms is 360 steps. */
const settings = { radius: 100, cooldownMs: 6000 };

describe('the pulse', () => {
  it('fires on a press, then not again until its cooldown has passed', () => {
    const pulse = createPulse();
    expect(pulseCharge(pulse, settings)).toBe(1);
    expect(stepPulse(pulse, true, settings)).toBe(true);
    // A press while it recharges does nothing, and is not kept for later.
    for (let k = 1; k < 360; k++)
      expect(stepPulse(pulse, k === 1 || k === 359, settings)).toBe(false);
    expect(pulseCharge(pulse, settings)).toBe(1);
    expect(stepPulse(pulse, false, settings)).toBe(false);
    expect(stepPulse(pulse, true, settings)).toBe(true);
  });

  it('recharges steadily, from just above 0 after it fires', () => {
    const pulse = createPulse();
    stepPulse(pulse, true, settings);
    expect(pulseCharge(pulse, settings)).toBeCloseTo(1 / 360, 12);
    for (let k = 0; k < 179; k++) stepPulse(pulse, false, settings);
    expect(pulseCharge(pulse, settings)).toBe(0.5);
  });

  it('never fires without a back part', () => {
    const pulse = createPulse();
    expect(stepPulse(pulse, true, null)).toBe(false);
    expect(pulse.age).toBeNull();
  });
});

describe('clearing', () => {
  it('clears only bullets that reach inside its radius', () => {
    const bullets = createBulletStore(8);
    // Each 5 px across: one reaching 0.1 px in, one 0.1 px short, one far.
    spawnBullet(bullets, 100 + 104.9, 100, 0, 0, 5);
    spawnBullet(bullets, 100, 100 - 105.1, 0, 0, 5);
    spawnBullet(bullets, 500, 500, 0, 0, 5);
    spawnBullet(bullets, 100, 100, 0, 0, 5);
    expect(clearBullets(bullets, 100, 100, 100)).toBe(2);
    expect(bullets.count).toBe(2);
    const left = [0, 1].map((i) => [bullets.x[i], bullets.y[i]]);
    expect(left).toContainEqual([100, 100 - 105.1]);
    expect(left).toContainEqual([500, 500]);
  });
});

describe('Q in the world', () => {
  /** A quiet room with the pulse fitted, and enemy bullets standing 50 and 300 px from you. */
  function armed(): World {
    const world = makeWorld(1, 0);
    expect(fitPart(world.player.build, 'back', 'pulse', world.content)).toBe(true);
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x + 50, y, 0, 0, 5);
    spawnBullet(world.enemyBullets, x, y - 300, 0, 0, 5);
    world.invulnerable = true;
    return world;
  }

  it('clears the enemy bullets near you, and leaves the rest and your own', () => {
    const world = armed();
    step(world, { ...NO_INPUT, aimAt: { x: 640, y: 0 }, fire: true });
    expect(world.playerBullets.count).toBe(1);
    step(world, { ...NO_INPUT, ability: true });
    expect(world.enemyBullets.count).toBe(1);
    expect(world.enemyBullets.y[0]).toBe(world.player.y - 300);
    expect(world.playerBullets.count).toBe(1);
    expect(world.tally.pulses).toBe(1);
    expect(statsOf(world).backs.back.pulse).toEqual({
      radius: 130,
      cooldownMs: 8000,
      turns: false,
    });
  });

  it('does nothing without a back part', () => {
    const world = armed();
    world.player.build.back = null;
    step(world, { ...NO_INPUT, ability: true });
    expect(world.enemyBullets.count).toBe(2);
    expect(world.tally.pulses).toBe(0);
  });

  it('does nothing while the mech is down', () => {
    const world = armed();
    const { armour } = world.player;
    armour.lost = statsOf(world).armour.pips;
    for (const slot of SLOT_NAMES) armour.offline[slot] = world.player.build[slot] !== null;
    takeHit(armour, 1, statsOf(world).armour, world.player.build, world.rng);
    expect(isDown(armour)).toBe(true);
    step(world, { ...NO_INPUT, ability: true });
    expect(world.enemyBullets.count).toBe(2);
  });
});
