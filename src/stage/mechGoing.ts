import type { Mech } from '../models/mech';
import { SIDES } from '../models/motion';
import { isDown } from '../sim/armour';
import { stepsIn } from '../sim/time';
import { ArmShows } from './armShows';
import { closed, Footwork } from './footwork';
import { MechLegs } from './mechLegs';
import { MechMotion, type Step } from './mechMotion';
import { MechRise } from './mechRise';
import { swingNow } from './meleePose';
import type { Moment } from './moment';
import { liftGuns, turnOver } from './scenes/onFloor';
import { depthOf, place } from './space';
import type { StagedMech } from './staging';
import { GUN_SLOT } from './wear';

const RADIANS = Math.PI / 180;
/** A jump further than this in one frame is a new place, not a step. */
const TELEPORT = 80;

/** Whether your mech is in a dash now, and any of yours across the room with it. One that a scene broke into waits with the simulation. */
export const isDashing = ({ world, stats, staging }: Moment): boolean => {
  const { age } = world.player.dash;
  return !staging && age !== null && age < stepsIn(stats.dash.durationMs);
};

/** Where a mech is to be drawn, and what the simulation did with it in its last step. */
export interface Stance {
  readonly x: number;
  readonly y: number;
  readonly last: Step;
}

/**
 * How a mech that does what you do stands and goes: yours, and each of its
 * doubles. Its legs carry it whichever they are, its body throws itself about
 * and comes round to the aim, and its arms do what your arms are doing.
 */
export class MechGoing {
  readonly feet = new Footwork(Math.PI);
  readonly legs = new MechLegs();
  readonly arms = new ArmShows();
  /** The rest of its body: how it throws itself about. */
  readonly body = new MechMotion();
  private readonly rise = new MechRise();
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  /** Whether a scripted scene had it when it was last drawn, and whether it is to be at rest when it is next. */
  private held = false;
  private settled = false;
  /** How far it moved in the last moment that moved it, for the flames behind it. */
  stepX = 0;
  stepY = 0;

  /** Takes on a mech that has just been built. One built behind the refit bay stands there, and lifts off when that closes. */
  wear(mech: Mech, moment: Moment): void {
    const { refit } = moment.world;
    this.legs.settle(mech, !refit, moment);
    this.body.wear(mech, refit !== null);
  }

  /**
   * Stands it where it is drawn, with its legs going under it and its torso
   * toward the aim, and poses it: or as a scripted scene has it, if one does.
   */
  move(mech: Mech, moment: Moment, { x, y, last }: Stance, staged: StagedMech | null = null): void {
    const { world, tuning, space, dt, time, stats } = moment;
    const { player } = world;
    const { walk } = tuning;
    const scale = tuning.stage.modelScale;
    const { rig } = mech;
    const { motion } = rig;
    if (staged && !this.held) this.settled = true;
    this.held = staged !== null;
    // Anything but a pair of legs is on the floor, and so is whatever a scripted scene has.
    const flies = mech.under === null && !staged;
    const dashing = isDashing(moment);
    const { dx, dy } = this.stepTo(x, y, dashing, staged, dt);
    // The chest comes round to the aim first, and the legs after the chest. A scene poses all of it itself.
    if (staged) this.body.rest(mech, staged.yaw, world);
    else this.body.step(mech, last, moment);
    if (staged) this.feet.yaw = staged.yaw;
    const lean = (dashing ? walk.dashLeanDeg : walk.leanDeg) * RADIANS;
    // A dash is several times faster than a walk, and its lean is given outright.
    const usual = dashing
      ? 40 / Math.max(1, stats.dash.distance / (stats.dash.durationMs / 1000) / scale)
      : 1;
    this.feet.step(
      motion,
      dx / scale,
      depthOf(space, dy) / scale,
      this.body.faces,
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
    const pace = dt > 0 ? 1 / scale / dt : 0;
    const going = {
      ...{ vx: dx * pace, vz: depthOf(space, dy) * pace, yaw: this.feet.yaw, dashing },
      up: !world.refit && !isDown(player.armour),
      out: player.armour.offline.legs,
    };
    if (this.settled) {
      mech.still();
      this.legs.settle(mech, motion.flight.air > 0, moment);
    }
    this.settled = false;
    this.legs.flare(this.body.brakeX, this.body.brakeZ);
    this.legs.step(mech, going, moment);
    motion.squat += ((dashing && !flies ? 0.35 : 0) - motion.squat) * closed(dt, 0.06);
    this.carry(mech, moment, staged);
    motion.act = staged?.act ?? null;
    if (staged) this.feet.yaw = staged.yaw;
    const { yaw } = this.feet;
    rig.root.scale.setScalar(scale);
    rig.root.rotation.set(0, yaw, 0);
    if (!staged) this.body.write(mech, yaw, moment);
    const high = this.rise.step(moment, staged !== null);
    place(rig.root.position, space, x, this.legs.footing(mech, moment, y), high);
    if (!staged) this.body.hold(mech, { x, y, aim: last.aim, high }, moment);
    const carried = staged !== null && !staged.walks;
    const ground = { x: x / scale, z: depthOf(space, y) / scale, yaw, carried };
    mech.pose(time, dt, ground, player.side.now);
    if (staged) {
      turnOver(mech, staged, scale);
      liftGuns(mech, scale);
    }
  }

  /** How far it has gone since it was last drawn. A new place is not gone to, but that a dash may be as fast as one is far. */
  private stepTo(
    x: number,
    y: number,
    dashing: boolean,
    staged: StagedMech | null,
    dt: number,
  ): { dx: number; dy: number } {
    let dx = x - this.lastX;
    let dy = y - this.lastY;
    // Also when it has never been drawn, since NaN is not under any limit.
    if (!(Math.hypot(dx, dy) < TELEPORT)) {
      dx = dy = 0;
      // After a scripted scene it goes on from where that had it.
      if (!Number.isNaN(this.lastX) && !dashing) this.body.letGo();
    }
    // A scripted scene carries it about, but where it has it walk.
    if (staged && !staged.walks) dx = dy = 0;
    this.lastX = x;
    this.lastY = y;
    if (dt > 0) {
      this.stepX = dx;
      this.stepY = dy;
    }
    return { dx, dy };
  }

  /** Holds each arm at what you aim at, kicked back by its shots, up behind a shield or swung for a blow. What a scene poses does none of that. */
  private carry(mech: Mech, { world, stats, tuning, dt }: Moment, staged: StagedMech | null): void {
    this.arms.settle(dt, tuning.walk.kickMs);
    for (const side of SIDES) {
      const arm = mech.rig.motion.arms[side];
      const slot = GUN_SLOT[side];
      arm.kick = this.arms.kickOf(slot);
      arm.aim = mech.holds(side) ? (staged?.act[`${side}Arm`].aim ?? 1) : 0;
      const gun = world.player.weapon.guns[slot];
      const settings = stats.guns[slot];
      const shield = !staged && gun.up && settings?.shield ? 1 : 0;
      arm.guard += (shield - arm.guard) * closed(dt, 0.05);
      arm.swing = staged ? 0 : swingNow(arm.swing, gun, settings, dt);
    }
  }

  /** How high over the floor a jump or a lift has it, in pixels. */
  get height(): number {
    return this.rise.height;
  }

  /** The shadow under it, for a mech the simulation, or a scripted scene, has at (x, y). */
  shade(mech: Mech, moment: Moment, x: number, y: number): void {
    this.legs.shade(mech, moment, x, y, this.rise.shadow(moment));
  }

  /** After a scripted scene: wherever that left it, it did not walk from there. If that was `cutShort`, it is set down at once. */
  release(cutShort: boolean): void {
    this.lastX = Number.NaN;
    if (cutShort && this.held) this.body.letGo();
  }

  /** Has it at rest when it is next seen, as after a visit to the refit bay. */
  settle(): void {
    this.body.letGo();
    this.settled = true;
  }
}
