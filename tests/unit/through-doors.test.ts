import { describe, expect, it } from 'vitest';
import type { Build } from '../../src/sim/build';
import { isLocked } from '../../src/sim/doors';
import type { Point } from '../../src/data/schemas';
import type { World } from '../../src/sim/world';
import { doorSides, leaveBy, makeRun, press, roomOf, goTo, wait, waive } from './runWorlds';

/** What keeps a place in the room begins at the mech again in the next one. */

/** A run in its first fight's room, taken as won, with these parts on. */
function roomWith(parts: Partial<Build>): World {
  const { world, run } = makeRun(1);
  Object.assign(world.player.build, { rightArm: null, back: null, ...parts });
  goTo(world, roomOf(run, 'fight')!);
  if (isLocked(run)) waive(world);
  return world;
}

/** How far the mech is from something, as it arrives in the next room. */
function gapAfterDoor(world: World, thing: () => Point): number {
  const { floor } = world.arena;
  const far = { x: floor.x + floor.w - 40, y: floor.y + floor.h - 40 };
  for (let i = 0; i < 90; i++) press(world, { aimAt: far, fire: i < 4 });
  const away = Math.hypot(thing().x - world.player.x, thing().y - world.player.y);
  expect(away).toBeGreaterThan(20);
  const from = world.run!.roomId;
  leaveBy(world, doorSides(world)[0]!);
  expect(world.run!.roomId).not.toBe(from);
  if (isLocked(world.run!)) waive(world);
  wait(world, 1);
  return Math.hypot(thing().x - world.player.x, thing().y - world.player.y);
}

describe('through a door', () => {
  it('a hand that has struck comes with you, and does not cross the room to you', () => {
    const world = roomWith({ leftArm: 'borrowed-hand' });
    const { restAhead, restAside } = world.tuning.strangeHand;
    const { leftArm } = world.player.strange.hands;
    const gap = gapAfterDoor(world, () => leftArm);
    expect(gap).toBeLessThanOrEqual(Math.hypot(restAhead, restAside) + 1);
    expect(leftArm.age).toBeNull();
  });

  it('a drone that was sent out starts from its mount', () => {
    const world = roomWith({ leftArm: 'spotter-drone^sentout' });
    const gap = gapAfterDoor(world, () => world.player.weapon.guns.leftArm.post!);
    expect(gap).toBeLessThanOrEqual(world.tuning.arms.spread + 2 * world.tuning.drones.speed);
  });
});
