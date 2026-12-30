import type { Arena } from './arena';
import { bodyFits } from './body';
import type { MechStats } from './build';
import { flare } from './gear';
import type { Player } from './player';
import { stepPulse } from './pulse';
import { GEAR_SLOTS } from './slots';
import { stepsIn } from './time';
import { backAs } from './worn';
import type { World } from './world';

/**
 * Updraft: Q lifts the mech off the floor. Up there nothing reaches it and it
 * reaches nothing, and cover is beneath it. It comes down once it is over
 * floor that has room for it.
 */

/** Whether the mech is off the floor. */
export const isLifted = ({ backs }: Player): boolean =>
  GEAR_SLOTS.some((slot) => backs[slot].gear.lift !== null);

/** Runs the lift for one step: before the mech moves. */
export function stepLift(world: World, pressed: boolean, stats: MechStats): void {
  const { player, arena } = world;
  for (const slot of GEAR_SLOTS) {
    const updraft = backAs(stats, slot, 'jets')?.updraft;
    const { gear } = player.backs[slot];
    if (gear.lift !== null) {
      gear.lift += 1;
      const over = !updraft || gear.lift >= stepsIn(updraft.ms);
      if (over && bodyFits(player, stats.player.bodyRadius, arena)) {
        gear.lift = null;
        flare(world, 'settle', player);
      }
    }
    if (!updraft) continue;
    if (stepPulse(gear.press, pressed && gear.lift === null, updraft)) {
      gear.lift = 0;
      flare(world, 'lift', player);
    }
  }
}

/** The room as the mech moves in it: with nothing standing in it, while it is above it all. */
export const groundUnder = (player: Player, arena: Arena): Arena =>
  isLifted(player) ? { ...arena, cover: [] } : arena;
