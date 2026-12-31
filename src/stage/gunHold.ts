import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Mech } from '../models/mech';
import type { Side } from '../models/motion';
import type { Gun, GunSettings } from '../sim/weapon';
import type { Bodywork } from './bodywork';
import { closed, turnBetween } from './footwork';
import type { Moment } from './moment';
import { aimOf, place, seenSlope, yawOf } from './space';

const muzzle = new Vector3();
const out = new Vector3();
const ACROSS = new Vector3(1, 0, 0);

/**
 * Keeps one gun where its shots are. The simulation fires from beside the
 * middle of a mech, whatever its body does: so while a gun fires, its muzzle
 * is drawn on that line and pointed along it, and the arm behind it has to
 * follow. Between shots it comes loose, and goes with the arm.
 */
export class GunHold {
  /** 1 while it is on its line, and less as it comes off it. */
  firm = 0;
  /** How far its shots turn from the aim, to meet at the pointer. */
  private toe = 0;
  private since = 9;
  /** From the grip or the shoulder to the muzzle, in the gun's own directions. */
  private readonly reach = new Vector3();
  /** How far its barrels point up as it is built, in radians. */
  private up = 0;

  /** Measures a gun that has just been put on. */
  measure(mech: Mech, side: Side): void {
    const part = mech.parts[side];
    this.reach.set(0, 0, 0);
    this.up = 0;
    this.rest();
    if (!part || part.muzzles.length === 0) return;
    const place = mech.holds(side) ? 'Grip' : 'Shoulder';
    const mount = mech.rig.mounts[`${side}${place}`];
    mech.rig.root.updateMatrixWorld(true);
    for (const { node, at, direction } of part.muzzles) {
      this.reach.add(mount.worldToLocal(node.localToWorld(out.copy(at))));
      // From one point to another, so that how large it is drawn does not matter.
      mount
        .worldToLocal(node.localToWorld(muzzle.copy(at).add(direction)))
        .sub(mount.worldToLocal(node.localToWorld(out.copy(at))));
      this.up += Math.atan2(muzzle.y, Math.hypot(muzzle.x, muzzle.z)) / part.muzzles.length;
    }
    this.reach.divideScalar(part.muzzles.length);
    // Tipped level, its muzzle comes down with it.
    this.reach.applyAxisAngle(ACROSS, this.up);
  }

  /** Lets go of it, as if it had not fired for long. */
  rest(): void {
    this.firm = 0;
    this.since = 9;
  }

  /** Whether it is firing, or about to. */
  get fires(): boolean {
    return this.firm >= 1;
  }

  /** Moves on by `dt` seconds. `shot` says whether it has fired since, along `aim`. */
  step(gun: Gun, aim: number, shot: boolean, dt: number, look: Tuning['turning']): void {
    this.since += dt;
    if (shot) {
      this.toe = gun.shotAngle - aim;
      this.since = 0;
    }
    if (this.since * 1000 < look.holdMs || gun.charge > 0) this.firm = 1;
    else this.firm -= this.firm * closed(dt, look.easeMs / 1000);
  }

  /**
   * Writes the line it is held on into its arm, for a mech that stands at
   * (x, y) in the room. `work` says how the arm swings it when nothing holds it.
   */
  write(
    mech: Mech,
    side: Side,
    x: number,
    y: number,
    settings: GunSettings,
    work: Bodywork,
    { world, tuning, space }: Moment,
  ): void {
    const { root, motion } = mech.rig;
    const { body } = motion;
    const arm = body.arms[side];
    const { firm, reach } = this;
    const { aim } = world.player;
    const loose = work.gunFaces(side);
    // Off its line it goes the way the arm swings it.
    const turned = loose + turnBetween(loose, yawOf(space, aim + this.toe)) * firm;
    const facing = aimOf(space, turned);
    const base = aimOf(space, loose + turnBetween(loose, yawOf(space, aim)) * firm);
    // As the simulation places it: beside the middle, and out along the shot. See armMuzzle.
    const beside = (side === 'left' ? -1 : 1) * tuning.arms.spread;
    const slide = work.slideOf(side);
    const far = settings.barrelLength - slide;
    const muzzleX = x - beside * Math.sin(base) + Math.cos(facing) * far;
    const muzzleY = y + beside * Math.cos(base) + Math.sin(facing) * far;
    place(muzzle, space, muzzleX, muzzleY, space.plane);

    muzzle.sub(root.position).divideScalar(root.scale.x);
    const legs = root.rotation.y;
    const sin = Math.sin(legs);
    const cos = Math.cos(legs);
    const way = turned - legs;
    const waySin = Math.sin(way);
    const wayCos = Math.cos(way);
    arm.x = muzzle.x * cos - muzzle.z * sin - reach.z * waySin - reach.x * wayCos;
    arm.y = muzzle.y - reach.y;
    arm.z = muzzle.x * sin + muzzle.z * cos - reach.z * wayCos + reach.x * waySin;
    arm.yaw = way;
    const slope = seenSlope(space);
    body.seenX = -slope * sin;
    body.seenZ = slope * cos;
    // In a spin it goes round with the body, unless it is firing.
    const ready = tuning.turning.readyHold * (1 - Math.abs(Math.sin(body.spin / 2))) * work.awake;
    const hand = mech.holds(side);
    arm.hold = hand ? ready + (1 - ready) * firm : 0;
    arm.level = hand ? 0 : firm;
    arm.rest = this.up;
    arm.back = Math.max(0, slide) / root.scale.x;
  }
}
