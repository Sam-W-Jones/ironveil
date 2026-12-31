import type { MechStats } from './build';
import { holdDoubles, stepDoubles } from './doubles';
import { ramAtSpeed } from './drift';
import { stepExchanges } from './exchange';
import { keepMark } from './fold';
import { guideShots } from './guide';
import { stepHands } from './hands';
import { stepIntake } from './intake';
import { stepOrbits } from './orbits';
import type { PlayerInput } from './player';
import { stepSinks } from './sinks';
import { GEAR_SLOTS } from './slots';
import type { World } from './world';

/**
 * What the strange parts of Phase 12 do, in the three places of a step where it
 * belongs. Each does nothing for a mech without the part it is for. `up` is
 * whether you are not down.
 */

/** Once you have moved, and before anything in the air does. */
export function moveStrange(world: World, stats: MechStats, input: PlayerInput, up: boolean): void {
  const { player, tally } = world;
  const pointed = stats.turnDeg > 0 || GEAR_SLOTS.some((slot) => stats.backs[slot].exchange);
  player.strange.aimAt = pointed && up ? input.aimAt : null;
  if (up) {
    if (player.dash.age === 0 && stats.dash.folds && !player.strange.mark) tally.strange.folds += 1;
    keepMark(player, stats);
    stepDoubles(world, stats, input.aimAt);
  } else holdDoubles(player);
  stepOrbits(world, stats, input.fire && up, input.aimAt);
  if (up) guideShots(world, stats, input.aimAt);
}

/** What hurts enemies up close, just before your bullets hit: what dies of either then pays out together. */
export function strikeStrange(
  world: World,
  stats: MechStats,
  input: PlayerInput,
  up: boolean,
): void {
  stepHands(world, stats, input.aimAt, up);
  world.tally.enemyHits += stepSinks(world, stats);
  if (up) world.tally.enemyHits += ramAtSpeed(world, stats);
}

/** What keeps bullets off you, last before the hits. */
export function guardStrange(
  world: World,
  stats: MechStats,
  input: PlayerInput,
  up: boolean,
): void {
  stepExchanges(world, stats, input.ability && up, input.aimAt);
  if (up) stepIntake(world, stats, input.fire, input.aimAt);
}
