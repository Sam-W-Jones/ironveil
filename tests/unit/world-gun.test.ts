import { describe, expect, it } from 'vitest';
import { isOverheated } from '../../src/sim/heat';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { statsOf, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

// In a quiet room, so no enemy can put the mech down mid-test.
const quiet = (seed: number): World => makeWorld(seed, 0);

describe('the gun', () => {
  const cannon = quiet(1).content.patterns.get('autocannon')!;
  /** Holds the trigger with the aim straight right, along open floor. */
  const fireRight = (world: World): PlayerInput => ({
    ...NO_INPUT,
    aimAt: { x: world.player.x + 300, y: world.player.y },
    fire: true,
  });

  it("fires the autocannon from the barrel's tip along the aim, at the pattern's speed", () => {
    const world = quiet(1);
    step(world, fireRight(world));
    const { player, playerBullets: shots } = world;
    const tip = player.x + world.tuning.mech.barrelLength;
    expect(shots.count).toBe(1);
    // It is drawn first at the tip, and moves from the next step.
    expect([shots.x[0], shots.y[0], shots.prevX[0], shots.prevY[0]]).toEqual([
      tip,
      player.y,
      tip,
      player.y,
    ]);
    expect([shots.radius[0], shots.damage[0]]).toEqual([cannon.bulletRadius, cannon.damage]);
    step(world, NO_INPUT);
    expect(shots.x[0]).toBeCloseTo(tip + cannon.speed / STEPS_PER_SECOND, 9);
    expect(shots.y[0]).toBe(player.y);
    expect(world.enemyBullets.count).toBe(0);
  });

  it('fires 8 shots a second while the trigger is held, and none once it is let go', () => {
    const world = quiet(1);
    const { heat } = world.player.weapon;
    // Bullets that reach the far wall are gone, so count the shots instead.
    const shots: number[] = [];
    for (let i = 0; i < STEPS_PER_SECOND; i++) {
      step(world, fireRight(world));
      if (heat.sinceShot === 0) shots.push(i);
    }
    expect(shots).toEqual([0, 8, 15, 23, 30, 38, 45, 53]);
    for (let i = 0; i < 30; i++) step(world, NO_INPUT);
    expect(heat.sinceShot).toBe(STEPS_PER_SECOND - 1 - 53 + 30);
  });

  it('follows pattern edits made in the debug panel from the next shot', () => {
    const world = quiet(1);
    world.content.patterns.get('autocannon')!.bulletsPerVolley = 3;
    world.content.patterns.get('autocannon')!.spreadDeg = 20;
    step(world, fireRight(world));
    expect(world.playerBullets.count).toBe(3);
  });

  it('locks when it overheats, and never stops the mech moving or dashing', () => {
    const world = quiet(1);
    const hold = { ...NO_INPUT, fire: true };
    // The 25th shot in a row overheats the gun, in step 180.
    for (let i = 0; i < 181; i++) step(world, hold);
    const { weapon } = world.player;
    expect(isOverheated(weapon.heat)).toBe(true);

    const start = world.player.x;
    step(world, { ...hold, moveX: 1, dash: true });
    for (let i = 0; i < 20; i++) step(world, { ...hold, moveX: 1 });
    const { dash, player } = statsOf(world);
    const walked = ((21 - dash.durationMs * 0.06) * player.moveSpeed) / 60;
    expect(world.player.x).toBeCloseTo(start + dash.distance + walked, 6);
    // Still locked, and not one shot since.
    expect(isOverheated(weapon.heat)).toBe(true);
    expect(weapon.heat.sinceShot).toBe(21);
  });
});
