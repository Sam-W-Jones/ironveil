import { GEAR_SLOTS } from '../sim/slots';
import { stepsIn } from '../sim/time';
import { backAs } from '../sim/worn';
import { closed } from './footwork';
import type { Moment } from './moment';

/** How long the last of a lift is, in steps, in which the mech comes down. */
const DESCENT = 9;
/** How fast the mech goes up and down, in seconds. */
const LIFT_TIME = 0.06;

/** How far through a jump the mech is, from 0 to 1, or null while its legs do not jump. */
export function jumpShare({ world, stats, alpha }: Moment): number | null {
  const { dash } = world.player;
  if (!stats.dash.aimed || dash.age === null || dash.reach === null) return null;
  const done = (dash.age + alpha) / Math.max(1, stepsIn(stats.dash.durationMs));
  return done < 1 ? done : null;
}

/** How high a jump has the mech now, in pixels. */
export const jumpHeight = (moment: Moment): number =>
  moment.tuning.gear.jumpPx * Math.sin(Math.PI * (jumpShare(moment) ?? 0));

/**
 * How high a mech is drawn over the floor, whatever legs it has: for back parts
 * that lift it, and for legs that jump over cover.
 */
export class MechRise {
  private lifted = 0;
  /** How high it is drawn now, in pixels. */
  height = 0;

  /** Follows a lift, up at once and down in its last steps, and a jump. */
  step(moment: Moment): number {
    const { world, stats, tuning, dt } = moment;
    let up = false;
    for (const slot of GEAR_SLOTS) {
      const { lift } = world.player.backs[slot].gear;
      const updraft = backAs(stats, slot, 'jets')?.updraft;
      if (lift === null || !updraft) continue;
      const left = stepsIn(updraft.ms) - lift;
      // Over something it cannot land on, it goes on past its time.
      up ||= left > DESCENT || left <= 0;
    }
    const wanted = up ? tuning.together.liftPx : 0;
    this.lifted += (wanted - this.lifted) * closed(dt, LIFT_TIME);
    this.height = Math.max(this.lifted, jumpHeight(moment));
    return this.height;
  }

  /** How large its shadow on the floor still is, as a share: it draws in as the mech leaves the floor. */
  shadow({ tuning }: Moment): number {
    return 1 - 0.45 * Math.min(1, this.height / Math.max(1, tuning.together.liftPx));
  }
}
