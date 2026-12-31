import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Mech } from '../models/mech';
import { isSide, type GunPlace } from '../models/motion';
import { armMount, type Bearing } from '../sim/mounts';
import type { GearSlot } from '../sim/slots';
import type { Gun, GunSettings } from '../sim/weapon';
import type { Bodywork } from './bodywork';
import { closed, turnBetween } from './footwork';
import type { Moment } from './moment';
import { aimOf, place as placeIn, seenSlope, yawOf } from './space';
import { GUN_SLOT, MODEL_SLOT } from './wear';

const RADIANS = Math.PI / 180;
const muzzle = new Vector3();
const out = new Vector3();
const ACROSS = new Vector3(1, 0, 0);

/** Whether what an arm fires leaves it along a line, which it is then held on: a blade, a shield or a hand has none, and what finds its own targets hangs loose. */
export const hasLine = ({ auto, sweep, shield, patternId, sink, hook }: GunSettings): boolean =>
  !auto && !sweep && !shield && (patternId !== undefined || !!sink || !!hook);

/** Whether an arm is at something that outlasts the step it was set off in: a weight that swings, a saw in its work, a maul on its way down, a hook that is out. */
const isAtWork = ({ ball, saw, maul, hook }: Gun): boolean =>
  ball.wind > 0 || saw.on !== null || maul.raised !== null || hook.phase !== null;

/** Where a gun is held, in the room: the mech behind it, and how high that is lifted off the floor. */
export interface Stood extends Bearing {
  readonly high: number;
}

/**
 * Keeps one gun where its shots are. The simulation fires from beside the
 * middle of a mech, or before or behind it, whatever its body does: so while a
 * gun fires, its muzzle is drawn on that line and pointed along it, and the
 * arm behind it has to follow. Between shots it comes loose, and goes with the
 * arm.
 */
export class GunHold {
  /** 1 while it is on its line, and less as it comes off it. */
  firm = 0;
  /** How far its shots turn from the aim, to meet at the pointer or to go for a target of their own. */
  private toe = 0;
  private since = 9;
  /** From the grip, the shoulder or the stand to the muzzle, in the gun's own directions. */
  private readonly reach = new Vector3();
  /** How far its barrels point up as it is built, in radians. */
  private up = 0;
  private readonly slot: GearSlot;

  constructor(private readonly place: GunPlace) {
    this.slot = GUN_SLOT[place];
  }

  /** Measures a gun that has just been put on. */
  measure(mech: Mech): void {
    const part = mech.partIn(MODEL_SLOT[this.slot]);
    this.reach.set(0, 0, 0);
    this.up = 0;
    this.rest();
    if (!part || part.muzzles.length === 0) return;
    const { place } = this;
    const { mounts } = mech.rig;
    const mount = isSide(place)
      ? mounts[`${place}${mech.holds(place) ? 'Grip' : 'Shoulder'}`]
      : mounts[place];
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
      this.toe = turnBetween(aim, gun.shotAngle);
      this.since = 0;
    }
    // Its line runs out to a hook, wherever you aim meanwhile.
    if (gun.hook.phase !== null) this.toe = turnBetween(aim, gun.hook.angle);
    if (this.since * 1000 < look.holdMs || gun.charge > 0 || isAtWork(gun)) this.firm = 1;
    else this.firm -= this.firm * closed(dt, look.easeMs / 1000);
  }

  /**
   * Writes the line it is held on into its arm or its stand, for a mech that
   * stands as `stood` says. `work` says how the arm swings it when nothing
   * holds it.
   */
  write(
    mech: Mech,
    { x, y, aim, high }: Stood,
    settings: GunSettings,
    work: Bodywork,
    { tuning, space }: Moment,
  ): void {
    const { root, motion } = mech.rig;
    const { body } = motion;
    const { place, firm, reach } = this;
    const held = isSide(place) ? body.arms[place] : body.stands[place];
    const hand = isSide(place) && mech.holds(place);
    const most = hand ? tuning.turning.mostToe * RADIANS : Math.PI;
    const toe = Math.max(-most, Math.min(most, this.toe));
    const loose = work.gunFaces(place);
    // Off its line it goes the way the arm swings it.
    const turned = loose + turnBetween(loose, yawOf(space, aim + toe)) * firm;
    const facing = aimOf(space, turned);
    const base = aimOf(space, loose + turnBetween(loose, yawOf(space, aim)) * firm);
    // As the simulation places it: on its mount, and out along the shot. See armMuzzle.
    const from = armMount({ x, y, aim: base }, this.slot, tuning.arms);
    const slide = work.slideOf(place);
    const far = settings.barrelLength - slide;
    const [muzzleX, muzzleY] = [from.x + Math.cos(facing) * far, from.y + Math.sin(facing) * far];
    // One in a jump holds them as high as it is: its arms would never reach down.
    placeIn(muzzle, space, muzzleX, muzzleY, space.plane + high);

    muzzle.sub(root.position).divideScalar(root.scale.x);
    const legs = root.rotation.y;
    const sin = Math.sin(legs);
    const cos = Math.cos(legs);
    const way = turned - legs;
    const waySin = Math.sin(way);
    const wayCos = Math.cos(way);
    held.x = muzzle.x * cos - muzzle.z * sin - reach.z * waySin - reach.x * wayCos;
    held.y = muzzle.y - reach.y;
    held.z = muzzle.x * sin + muzzle.z * cos - reach.z * wayCos + reach.x * waySin;
    held.yaw = way;
    const slope = seenSlope(space);
    body.seenX = -slope * sin;
    body.seenZ = slope * cos;
    // In a spin it goes round with the body, unless it is firing.
    const ready = tuning.turning.readyHold * (1 - Math.abs(Math.sin(body.spin / 2))) * work.awake;
    held.hold = hand ? ready + (1 - ready) * firm : 0;
    held.level = hand ? 0 : firm;
    held.rest = this.up;
    held.back = Math.max(0, slide) / root.scale.x;
  }
}
