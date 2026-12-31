import { bodyFits } from '../sim/body';
import { GEAR_SLOTS } from '../sim/slots';
import { stepsIn } from '../sim/time';
import { backAs } from '../sim/worn';
import { closed } from './footwork';
import { leapOf } from './leap';
import type { Moment } from './moment';

/** How long the last of a lift is, in steps, in which the mech comes down. */
const DESCENT = 9;
/** How fast the mech goes up and down, in seconds. */
const LIFT_TIME = 0.06;

/**
 * How high a mech is drawn over the floor, whatever legs it has: for back parts
 * that lift it, and for legs that jump over cover.
 */
export class MechRise {
  private lifted = 0;
  /** How much of a jump shows, from 0 to 1. */
  private jumps = 1;
  /** How high it is drawn now, in pixels. */
  height = 0;

  /**
   * Follows a lift, up at once and down in its last steps, and a jump. The
   * simulation holds both through a scripted scene, so a mech that the scene
   * leaves alone comes down for it, unless it is over cover: it goes up again
   * after. One that a scene has `staged` is where that says.
   */
  step(moment: Moment, staged = false): number {
    if (staged) return (this.lifted = this.jumps = this.height = 0);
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
    const { player, arena } = world;
    const lands = moment.staging != null && bodyFits(player, tuning.player.bodyRadius, arena);
    const wanted = up && !lands ? tuning.together.liftPx : 0;
    this.lifted += (wanted - this.lifted) * closed(dt, LIFT_TIME);
    this.jumps += (Number(!lands) - this.jumps) * closed(dt, LIFT_TIME);
    this.height = Math.max(this.lifted, (leapOf(moment)?.height ?? 0) * this.jumps);
    return this.height;
  }

  /** How large its shadow on the floor still is, as a share: it draws in as the mech leaves the floor. */
  shadow({ tuning }: Moment): number {
    return 1 - 0.45 * Math.min(1, this.height / Math.max(1, tuning.together.liftPx));
  }
}
