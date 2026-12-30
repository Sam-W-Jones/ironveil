import { bulletPace } from './backs';
import type { MechStats } from './build';
import type { Player } from './player';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { World } from './world';

/**
 * How fast the enemies' whole side of the room goes (Phase 12: a core's
 * `held`), beside a stillness, which slows only what they have in the air.
 * With such a core it goes by you: at its full pace while you walk or dash,
 * and at a share of it while you stand. Their bullets and shells get that
 * share of every step. The enemies themselves, whose timing is in whole steps,
 * act in that share of the steps instead.
 */
export interface HeldSettings {
  /** The share of its pace the enemies' side keeps while you stand still. */
  readonly share: number;
  /** How long it takes to go from the one to the other. */
  readonly easeMs: number;
}

export interface SidePace {
  /** Its pace now, from 0 to 1. */
  now: number;
  /** How much of a step the enemies are owed. They act once it is a whole one. */
  owed: number;
}

export const createSidePace = (): SidePace => ({ now: 1, owed: 0 });

/** The share of a step the enemies' bullets and shells get in the coming one: the core's hold or a stillness, whichever slows them more. */
export const airPace = ({ side, backs }: Player, stats: MechStats): number =>
  Math.min(side.now, bulletPace(backs, stats.backs));

/** Sets the pace for a step you have just moved in, and returns whether the enemies act in it. */
export function stepSidePace({ player }: World, { held, player: legs }: MechStats): boolean {
  const { side } = player;
  if (!held) {
    side.now = 1;
    side.owed = 0;
    return true;
  }
  const { share, easeMs } = held;
  const moved = Math.hypot(player.x - player.prevX, player.y - player.prevY) * STEPS_PER_SECOND;
  const wanted = share + (1 - share) * Math.min(1, legs.moveSpeed > 0 ? moved / legs.moveSpeed : 1);
  const most = (1 - share) / Math.max(1, stepsIn(easeMs));
  side.now += Math.min(most, Math.max(-most, wanted - side.now));
  side.owed += side.now;
  // A hair under a whole step counts as one, or a pace of a half would lose one now and then.
  if (side.owed < 1 - 1e-9) return false;
  side.owed = Math.max(0, side.owed - 1);
  return true;
}
