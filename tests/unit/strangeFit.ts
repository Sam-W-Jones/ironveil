import { putPart, type Build, type SlotName } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import type { Enemy } from '../../src/sim/enemies';
import { step, type World } from '../../src/sim/world';
import { openRoom } from './foes';
import { strip } from './oddParts';
import { addTarget } from './shootingRange';

/** Shared by the tests of the strange parts: a plain room with nothing on the mech but what is to be tried. */

/** You at (300, 450) in an open room of 1200 × 900, with no arm, head or back but these. */
export function strangeRoom(
  parts: Partial<Build>,
  options: Parameters<typeof openRoom>[0] = {},
): World {
  const world = openRoom({ you: { x: 300, y: 450 }, ...options });
  strip(world);
  for (const [slot, id] of Object.entries(parts)) putPart(world.player.build, slot as SlotName, id);
  return world;
}

/** Steps with these keys held, so many times. */
export function hold(world: World, keys: Partial<PlayerInput>, steps = 1): void {
  for (let k = 0; k < steps; k++) step(world, { ...NO_INPUT, ...keys });
}

/** An enemy at (x, y) that never moves or fires, and does not die of anything here. */
export function dummy(world: World, x: number, y: number): Enemy {
  const { player } = world;
  return addTarget(world, x - player.x, 1000, y - player.y);
}
