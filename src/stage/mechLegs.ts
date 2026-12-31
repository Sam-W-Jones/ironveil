import type { Tuning } from '../config/tuning';
import type { Mech } from '../models/mech';
import { hangBelow, MechFlight, shadeMech, type Going } from './mechFlight';
import type { MechNoise } from './mechNoise';
import type { Moment } from './moment';
import { DEAD_SIDE } from './thrusters';
import { Tread } from './tread';

/** What a moment asks of your mech's legs. */
export interface Ask extends Omit<Going, 'wounded'> {
  /** Whether the legs are offline. */
  readonly out: boolean;
}

/**
 * What carries your mech, whichever legs it has: in the air on thrusters, or
 * on the floor on many legs or tracks. This moves them on, draws what they do
 * to the floor and the air under them, and says what can be heard of it.
 */
export class MechLegs {
  private readonly flight = new MechFlight();
  private readonly tread = new Tread();
  private dashing = false;
  private moving = false;
  private heavy = false;

  /** Puts a mech that has just been built where it will be: in the air, or on its feet. */
  settle(mech: Mech, up: boolean, { tuning }: Moment): void {
    this.flight.settle(mech, up, tuning, tuning.stage.modelScale);
  }

  /** How quickly they come round to a new direction: heavy ones take their time. */
  turnMs({ choice }: Mech, { flight, tread, walk }: Tuning): number {
    const { under } = choice.body;
    if (!under) return flight.turnMs;
    if (under === 'quad') return walk.turnMs;
    return under === 'six' ? tread.sixTurnMs : tread.hullTurnMs;
  }

  /** Moves them on. Pose the mech after it. */
  step(mech: Mech, { out, ...going }: Ask, { time, dt, tuning }: Moment): void {
    this.dashing = going.dashing;
    this.moving = dt > 0;
    this.heavy = mech.choice.body.under === 'six';
    if (mech.under) {
      mech.under.limp = out;
      return;
    }
    const wounded = out ? DEAD_SIDE : null;
    this.flight.step(mech, { ...going, wounded }, time, dt, tuning, tuning.stage.modelScale);
  }

  /** Has whatever thrusters it has push a moment harder, as to stop at the end of a dash. */
  flare(x: number, z: number): void {
    this.flight.flare(x, z);
  }

  /** Flames, dust, smoke and marks. Call it after the pose. */
  draw(mech: Mech, moment: Moment): void {
    const { modelScale } = moment.tuning.stage;
    if (mech.under) this.tread.draw(mech.under, moment, modelScale);
    else this.flight.draw(mech, moment, modelScale);
  }

  /** The room's y of the floor under it, for a mech the simulation has at `y`. */
  footing(mech: Mech, { tuning, space }: Moment, y: number): number {
    return y + hangBelow(mech, tuning, space);
  }

  /** The shadow under it, for a mech the simulation has at (x, y). */
  shade(mech: Mech, moment: Moment, x: number, y: number): void {
    const { modelScale } = moment.tuning.stage;
    const { air } = mech.rig.motion.flight;
    shadeMech(moment.marks, x, this.footing(mech, moment, y), modelScale, air);
  }

  /** What can be heard of them now: nothing while the fight stands still, but for the count of steps. */
  noise(mech: Mech | null): MechNoise {
    const { dashing, tread, flight, heavy } = this;
    const on = mech !== null && this.moving;
    return {
      rush: on && !mech.under ? flight.thrusters.effort : 0,
      dashing: on && dashing,
      tracks: on && mech.under?.tracks ? tread.running : 0,
      steps: tread.steps,
      heavy,
    };
  }
}
