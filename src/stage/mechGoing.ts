import type { Mech } from '../models/mech';
import { SIDES, type Side } from '../models/motion';
import { isDown } from '../sim/armour';
import type { Bearing } from '../sim/mounts';
import { stepsIn } from '../sim/time';
import { ArmShows } from './armShows';
import { closed, Footwork } from './footwork';
import { MechLegs } from './mechLegs';
import { MechRise } from './mechRise';
import { swingNow } from './meleePose';
import type { Moment } from './moment';
import { depthOf, place, yawOf } from './space';

const ARM_OF: Readonly<Record<Side, 'leftArm' | 'rightArm'>> = {
  left: 'leftArm',
  right: 'rightArm',
};
const RADIANS = Math.PI / 180;
/** A jump further than this in one frame is a new place, not a step. */
const TELEPORT = 80;

/** Whether your mech is in a dash now, and any of yours across the room with it. */
export const isDashing = ({ world, stats }: Moment): boolean => {
  const { age } = world.player.dash;
  return age !== null && age < stepsIn(stats.dash.durationMs);
};

/**
 * How a mech that does what you do stands and goes: yours, and each of its
 * doubles. Its legs carry it whichever they are, its torso comes round to the
 * aim, and its arms do what your arms are doing.
 */
export class MechGoing {
  readonly feet = new Footwork(Math.PI);
  readonly legs = new MechLegs();
  readonly arms = new ArmShows();
  private readonly rise = new MechRise();
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  /** How far it moved in the last moment that moved it, for the flames behind it. */
  stepX = 0;
  stepY = 0;

  /** Stands it where it is drawn, with its legs going under it and its torso toward the aim, and poses it. */
  move(mech: Mech, moment: Moment, { x, y, aim }: Bearing): void {
    const { world, tuning, space, dt, time, stats } = moment;
    const { player } = world;
    const { walk } = tuning;
    // Anything but a pair of legs is on the floor.
    const flies = mech.under === null;
    const scale = tuning.stage.modelScale;
    let dx = x - this.lastX;
    let dy = y - this.lastY;
    // Also when it has never been drawn, since NaN is not under any limit.
    if (!(Math.hypot(dx, dy) < TELEPORT)) dx = dy = 0;
    this.lastX = x;
    this.lastY = y;
    if (dt > 0) {
      this.stepX = dx;
      this.stepY = dy;
    }
    const { rig } = mech;
    const { motion } = rig;
    const dashing = isDashing(moment);
    const lean = (dashing ? walk.dashLeanDeg : walk.leanDeg) * RADIANS;
    // A dash is several times faster than a walk, and its lean is given outright.
    const usual = dashing
      ? 40 / Math.max(1, stats.dash.distance / (stats.dash.durationMs / 1000) / scale)
      : 1;
    this.feet.step(
      motion,
      dx / scale,
      depthOf(space, dy) / scale,
      yawOf(space, aim),
      dt,
      (direction) => rig.longestStride(direction),
      {
        cadence: walk.cadence,
        turnTime: this.legs.turnMs(mech, tuning) / 1000,
        lean: lean * usual,
        leanTime: walk.leanMs / 1000,
        flies,
      },
    );
    const { yaw } = this.feet;
    const pace = dt > 0 ? 1 / scale / dt : 0;
    const going = {
      ...{ vx: dx * pace, vz: depthOf(space, dy) * pace, yaw, dashing },
      up: !world.refit && !isDown(player.armour),
      out: player.armour.offline.legs,
    };
    this.legs.step(mech, going, moment);
    motion.squat += ((dashing && !flies ? 0.35 : 0) - motion.squat) * closed(dt, 0.06);
    this.arms.settle(dt, walk.kickMs);
    for (const side of SIDES) {
      const arm = motion.arms[side];
      arm.kick = this.arms.kickOf(ARM_OF[side]);
      arm.aim = mech.holds(side) ? 1 : 0;
      const gun = player.weapon.guns[ARM_OF[side]];
      const settings = stats.guns[ARM_OF[side]];
      const shield = gun.up && settings?.shield ? 1 : 0;
      arm.guard += (shield - arm.guard) * closed(dt, 0.05);
      arm.swing = swingNow(arm.swing, gun, settings, dt);
    }
    rig.root.scale.setScalar(scale);
    rig.root.rotation.y = yaw;
    const height = this.rise.step(moment);
    place(rig.root.position, space, x, this.legs.footing(mech, moment, y), height);
    const ground = { x: x / scale, z: depthOf(space, y) / scale, yaw };
    mech.pose(time, dt, ground, player.side.now);
  }

  /** How high over the floor a jump or a lift has it, in pixels. */
  get height(): number {
    return this.rise.height;
  }

  /** The shadow under it, for a mech the simulation has at (x, y). */
  shade(mech: Mech, moment: Moment, x: number, y: number): void {
    this.legs.shade(mech, moment, x, y, this.rise.shadow(moment));
  }
}
