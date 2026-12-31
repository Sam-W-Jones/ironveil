import type { MechStats } from './build';
import { ramCrates } from './dashRam';
import { leaveDecoy } from './decoys';
import { lightFire } from './fires';
import { isHauled, stepHaul } from './haul';
import { sprayOnDash } from './heatQuirks';
import { stepKick } from './kick';
import { carryOff, groundUnder, stepLift } from './lift';
import { stepPlayer, type PlayerInput } from './player';
import { rampPace } from './ramp';
import { shieldPace } from './shield';
import { paySkate } from './skate';
import { leaveSmoke } from './smoke';
import { stepStill } from './standQuirks';
import type { World } from './worldState';

/**
 * Everything that moves your mech in a step, and what it leaves behind it. A
 * lift comes first, as cover is nothing to a mech that is over it. Then its
 * legs, what carries it in their place, and what throws it back. What it
 * leaves goes where it now is.
 */
export function moveMech(world: World, input: PlayerInput, stats: MechStats): void {
  const { player } = world;
  ramCrates(world, stats);
  const { weapon } = player;
  const slowed = Math.min(shieldPace(weapon, stats.guns), rampPace(weapon, stats.guns));
  // Its legs do nothing while something carries it.
  const pace = isHauled(player.haul) ? 0 : slowed;
  stepLift(world, input.ability, stats);
  stepPlayer(player, input, groundUnder(player, world.arena), stats, pace);
  stepHaul(world, stats);
  stepKick(world, stats);
  carryOff(world, stats);
  if (player.dash.age === 0) world.tally.dashes += 1;
  stepStill(world);
  paySkate(world, stats);
  lightFire(world, stats);
  leaveDecoy(world, stats);
  leaveSmoke(world, stats);
  sprayOnDash(world, stats);
}
