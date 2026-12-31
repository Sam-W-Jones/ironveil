import type { Arena } from './arena';
import { bodyFits, nearestFit } from './body';
import type { MechStats } from './build';
import { flare } from './gear';
import type { Player } from './player';
import { stepPulse } from './pulse';
import { GEAR_SLOTS } from './slots';
import { STEPS_PER_SECOND, stepsIn } from './time';
import { backAs } from './worn';
import type { World } from './world';

/**
 * Updraft: Q lifts the mech off the floor. Up there nothing reaches it and it
 * reaches nothing, and cover is beneath it. It comes down when its time is up,
 * or if that is over cover, once it has been carried off to the nearest floor
 * that has room for it.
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
      if (isOver(gear.lift, updraft) && bodyFits(player, stats.player.bodyRadius, arena)) {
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

const isOver = (lift: number, updraft: { readonly ms: number } | undefined): boolean =>
  !updraft || lift >= stepsIn(updraft.ms);

/** Carries a mech whose time is up off the cover it is over, faster than any legs go against it. Run once it has moved. */
export function carryOff({ player, arena, tuning }: World, stats: MechStats): void {
  const { bodyRadius } = stats.player;
  const stays = GEAR_SLOTS.some((slot) => {
    const { lift } = player.backs[slot].gear;
    return lift !== null && isOver(lift, backAs(stats, slot, 'jets')?.updraft);
  });
  if (!stays || bodyFits(player, bodyRadius, arena)) return;
  const floor = nearestFit(player, bodyRadius, arena);
  const dx = floor.x - player.x;
  const dy = floor.y - player.y;
  const far = Math.hypot(dx, dy);
  const share = Math.min(1, tuning.together.carryOff / STEPS_PER_SECOND / Math.max(1e-6, far));
  player.x += dx * share;
  player.y += dy * share;
}

/** The room as the mech moves in it: with nothing standing in it, while it is above it all. */
export const groundUnder = (player: Player, arena: Arena): Arena =>
  isLifted(player) ? { ...arena, cover: [] } : arena;
