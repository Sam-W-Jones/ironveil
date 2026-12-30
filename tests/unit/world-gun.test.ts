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

  it("fires the autocannon from the left arm's barrel tip toward the aim point", () => {
    const world = quiet(1);
    const input = fireRight(world);
    step(world, input);
    const { player, playerBullets: shots } = world;
    const { spread } = world.tuning.arms;
    // Aiming right, the left arm is above the centre. Its shot heads from
    // there for the aim point, 300 px to the right.
    const facing = Math.atan2(spread, 300);
    const tip = {
      x: player.x + 24 * Math.cos(facing),
      y: player.y - spread + 24 * Math.sin(facing),
    };
    expect(shots.count).toBe(1);
    // It is drawn first at the tip, and moves from the next step.
    expect(shots.x[0]).toBeCloseTo(tip.x, 9);
    expect(shots.y[0]).toBeCloseTo(tip.y, 9);
    expect([shots.prevX[0], shots.prevY[0]]).toEqual([shots.x[0], shots.y[0]]);
    expect([shots.radius[0], shots.damage[0]]).toEqual([cannon.bulletRadius, cannon.damage]);
    step(world, NO_INPUT);
    const move = cannon.speed / STEPS_PER_SECOND;
    expect(shots.x[0]).toBeCloseTo(tip.x + move * Math.cos(facing), 9);
    expect(shots.y[0]).toBeCloseTo(tip.y + move * Math.sin(facing), 9);
    expect(world.enemyBullets.count).toBe(0);
  });

  it('fires each arm from its own side, and both shots head for the aim point', () => {
    const world = quiet(1);
    world.player.build.rightArm = 'scattergun';
    const input = fireRight(world);
    const aim = input.aimAt!;
    step(world, input);
    const { player, playerBullets: shots } = world;
    // One autocannon round from the left, eight pellets from the right.
    expect(shots.count).toBe(9);
    const above = [...Array(9).keys()].filter((i) => shots.y[i]! < player.y);
    expect(above).toEqual([0]);
    step(world, NO_INPUT);
    // The autocannon round and the middle pellets fly straight at the aim
    // point: the line along their last step passes through it.
    const missBy = (i: number) => {
      const dx = shots.x[i]! - shots.prevX[i]!;
      const dy = shots.y[i]! - shots.prevY[i]!;
      return (
        Math.abs(dx * (aim.y - shots.prevY[i]!) - dy * (aim.x - shots.prevX[i]!)) /
        Math.hypot(dx, dy)
      );
    };
    expect(missBy(0)).toBeLessThan(1e-9);
    // Eight pellets over 30°: the middle two are about 2° either side of the centre.
    const pellets = [1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
      Math.atan2(shots.y[i]! - shots.prevY[i]!, shots.x[i]! - shots.prevX[i]!),
    );
    const centre = (pellets[3]! + pellets[4]!) / 2;
    const mount = { x: player.x, y: player.y + world.tuning.arms.spread };
    expect(centre).toBeCloseTo(Math.atan2(aim.y - mount.y, aim.x - mount.x), 9);
  });

  it('stops an arm emptied part way through its pattern', () => {
    const world = quiet(1);
    const cannonPattern = world.content.patterns.get('autocannon')!;
    Object.assign(cannonPattern, { volleys: 3, volleyIntervalMs: 100 });
    step(world, fireRight(world));
    expect(world.player.weapon.guns.leftArm.emitter.pattern).not.toBeNull();
    world.player.build.leftArm = null;
    for (let i = 0; i < 20; i++) step(world, NO_INPUT);
    expect(world.tally.shots).toBe(1);
    expect(world.player.weapon.guns.leftArm.emitter.pattern).toBeNull();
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
