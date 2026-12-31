import type { Tuning } from '../config/tuning';
import type { Mech } from '../models/mech';
import type { Side } from '../models/motion';
import { SHADOW, type FightMarks } from './fightMarks';
import { flightSettings } from './flightSettings';
import { Flightwork } from './flightwork';
import type { Moment } from './moment';
import { standBelow, type Space } from './space';
import { Thrusters } from './thrusters';

/** How much of a leap is taken back on the screen, so that the body stays by its hitbox. */
const LEAP_HELD = 0.7;

/** How one moment moved a mech, in model units a second along the stage. */
export interface Going {
  readonly vx: number;
  readonly vz: number;
  /** The way its legs face. */
  readonly yaw: number;
  readonly dashing: boolean;
  /** Whether it is to be in the air, rather than on its feet. */
  readonly up: boolean;
  /** The side whose thrusters are out, or null. */
  readonly wounded: Side | null;
}

/**
 * A mech with two legs in the air: how it hangs, and what holds it there.
 * Yours has one and the boss that is a mech has another. One that stands on
 * something else has nothing of this.
 */
export class MechFlight {
  readonly thrusters = new Thrusters();
  private readonly work = new Flightwork();
  private dashing = false;

  /** Puts a mech that has just been built where it will be: in the air, or on its feet. */
  settle({ rig }: Mech, up: boolean, tuning: Pick<Tuning, 'flight'>, scale: number): void {
    this.work.settle(rig.motion, up, flightSettings(tuning, scale, false));
    if (!up) this.thrusters.douse();
  }

  /** Has it stand on its feet with its thrusters out, as long as a scripted scene has it. It lifts off from there. */
  stand({ rig }: Mech): void {
    if (rig.motion.flight.air > 0) this.work.stand(rig.motion);
    this.thrusters.douse();
  }

  /** Moves its legs and its lean on. Pose the mech after it. */
  step(
    { rig }: Mech,
    going: Going,
    time: number,
    dt: number,
    look: Pick<Tuning, 'flight'>,
    scale: number,
  ): void {
    const { vx, vz, yaw, dashing, up, wounded } = going;
    this.dashing = dashing;
    const settings = flightSettings(look, scale, dashing);
    this.work.step(rig.motion, vx, vz, yaw, time, dt, up, wounded, settings);
  }

  /** Has its thrusters push a moment harder: see Flightwork. */
  flare(x: number, z: number): void {
    this.work.flare(x, z);
  }

  /** Its flames, the light under it and the dust. Call it after the pose. */
  draw({ rig }: Mech, moment: Moment, scale: number): void {
    const { work, dashing } = this;
    const demand = { flight: rig.motion.flight, work, dashing, scale };
    this.thrusters.draw(rig.jets, rig.jetKind, demand, moment);
  }
}

/**
 * How much further down the room a mech is drawn while it is in the air, in
 * pixels of the room. It hangs over the spot where it would stand, so that on
 * the screen its waist stays on the hitbox and its barrels on their shots.
 */
export const hangBelow = (
  { rig }: Mech,
  { flight }: Pick<Tuning, 'flight'>,
  space: Space,
): number => {
  const { flight: hangs, body } = rig.motion;
  // One that leaps is let up a little of the way, or it would not be seen to.
  const leaps = Math.max(0, body.shiftY) * rig.root.scale.y * LEAP_HELD;
  return standBelow(space, flight.risePx * hangs.air + leaps);
};

/**
 * The soft shadow under a mech at room point (x, y). In the air it is a small
 * dark one, under it and apart from its feet, in a faint wide one. One that a
 * scripted scene has `up` model units over the floor has a wider and a
 * fainter one the higher it is.
 */
export function shadeMech(
  marks: FightMarks,
  x: number,
  y: number,
  scale: number,
  air: number,
  up = 0,
): void {
  const high = up / 12;
  marks.onFloor(x, y, 5.2 * scale * (1 + high * 0.4), SHADOW, (1 - 0.55 * air) / (1 + high) ** 2);
  marks.onFloor(x, y, 2.9 * scale, SHADOW, air);
}
