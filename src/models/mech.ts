import type { MeshOptions } from './bake';
import { whipTips } from './bodyPose';
import { FRAMES, type BodyChoice } from './frame';
import { CROUCH_DEPTH, Machine } from './machine';
import { REST_CARRY, SIDES, type Side } from './motion';
import { Part } from './part';
import { PART_FORMS, type PartId } from './partForms';
import { MechRig } from './rig';
import { Rock } from './rock';
import type { Skin } from './skin';
import { UNDERS } from './under';

/** The game's six slots, by the names the models use. */
export const MECH_SLOTS = ['core', 'legs', 'head', 'left', 'right', 'back'] as const;
export type MechSlot = (typeof MECH_SLOTS)[number];

/** A weapon, and whether the hand holds it or the shoulder carries it. */
export interface ArmChoice {
  readonly form: PartId;
  readonly mount: 'hand' | 'shoulder';
}

/** Everything a mech wears. */
export interface MechChoice {
  readonly body: BodyChoice;
  readonly left: ArmChoice | null;
  readonly right: ArmChoice | null;
  readonly back: PartId | null;
  /** The slots whose parts have the Veil's finish. Left out, none has. */
  readonly veiled?: readonly MechSlot[];
}

/** Whether two mechs would be built from the same shapes. */
export const sameMech = (a: MechChoice, b: MechChoice): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** Where a mech is on the ground, in model units, and the way its legs face. */
export interface Ground {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** A step further than this in one pose is a new place. */
const JUMP = 15;
const NOWHERE: Ground = { x: 0, z: 0, yaw: 0 };
/** How far a full squat sinks a mech. */
const SQUAT = 0.42;
/** How far what it stands on tips toward the side that has given out, in radians. */
const TIPPED = 0.07;

/** A whole mech: a body with its weapons in its hands or on its shoulders and its back part on. */
export class Mech {
  readonly rig: MechRig;
  readonly parts: Readonly<Record<'left' | 'right' | 'back', Part | null>>;
  /** What it stands on in place of the body's own two legs, or null. It chooses its own footholds, so `pose` has to know where it is. */
  readonly under: Machine | null;
  private readonly rock = new Rock();
  /** The heavy ones rock on what carries them. Four legs have always stood level. */
  private readonly rocks: boolean;
  private tipped = 0;

  constructor(
    readonly choice: MechChoice,
    options: MeshOptions = {},
  ) {
    this.rig = new MechRig(choice.body, options);
    const { rig } = this;
    const arm = (side: Side): Part | null => {
      const worn = choice[side];
      if (!worn) return null;
      const info = PART_FORMS[worn.form];
      const part = new Part(info.model, options);
      const held = worn.mount === 'hand';
      const place = held ? 'Grip' : 'Shoulder';
      part.root.position.set(...info.fitted);
      rig.mounts[`${side}${place}`].add(part.root);
      return part;
    };
    const back = choice.back && new Part(PART_FORMS[choice.back].model, options);
    if (back) rig.mounts.back.add(back.root);
    this.parts = { left: arm('left'), right: arm('right'), back: back || null };
    for (const side of SIDES) this.holdArm(side);
    const { under } = choice.body;
    this.under = under ? new Machine(UNDERS[under], options) : null;
    this.rocks = under === 'six' || under === 'tracks';
    if (this.under) rig.root.add(this.under.root);
    this.under?.land();
    for (const slot of choice.veiled ?? []) {
      const skin = this.skinOf(slot);
      if (skin) skin.veil = 1;
    }
    rig.pose(0, true);
  }

  /**
   * Puts everything where the rig's motion says, `time` seconds into its
   * idle and `dt` after the last pose. Two legs follow the motion's walk or
   * its flight; anything else goes after the `ground` it is over.
   */
  pose(time: number, dt = 0, ground = NOWHERE): void {
    const { rig, under } = this;
    // The hidden pair must not bob the body.
    if (under) rig.motion.walk.stride = 0;
    if (under) this.ride(under, time, dt, ground);
    rig.pose(time);
    const { motion, skins } = rig;
    whipTips(motion.body, motion.twist, motion.look, skins.head, this.parts.back?.skin ?? null);
  }

  /** Moves on what it stands on, and says how that carries the hips. */
  private ride(under: Machine, time: number, dt: number, ground: Ground): void {
    const { rig } = this;
    const { motion, root, body } = under;
    if (Math.hypot(ground.x - motion.x, ground.z - motion.z) > JUMP) {
      Object.assign(motion, ground, { vx: 0, vz: 0 });
      under.land();
    } else if (dt > 0) {
      const settle = 1 - Math.exp(-dt / 0.05);
      motion.vx += ((ground.x - motion.x) / dt - motion.vx) * settle;
      motion.vz += ((ground.z - motion.z) / dt - motion.vz) * settle;
    }
    Object.assign(motion, ground);
    const { body: throws } = rig.motion;
    // It goes down on its legs, and up with them.
    const up = Math.max(0, throws.shiftY);
    const down = up - throws.shiftY;
    const sunk = rig.motion.squat * SQUAT + down;
    // What has given out lets that side down.
    const tips = under.limp && this.rocks;
    this.tipped += ((tips ? TIPPED : 0) - this.tipped) * Math.min(1, dt * 6);
    if (this.rocks) this.rock.step(motion.yaw, motion.vx, motion.vz, dt);
    motion.leanForward = this.rock.forward + throws.hullForward;
    motion.leanSide = this.rock.side - this.tipped + throws.hullSide;
    under.tuck = throws.tuck;
    under.carried = throws.carried > 0;
    under.behind = throws.strideBack;
    under.beside = throws.strideSide;
    motion.crouch = sunk / CROUCH_DEPTH;
    under.pose(time, dt);
    // It hangs under the rig, which is already where it stands, and leaves the floor with it.
    root.position.set(throws.shiftX, up, throws.shiftZ);
    root.rotation.y = 0;
    // The core rides on this one's hips, which may be lower than those the rig was measured for, and goes over with them.
    throws.rideHigh = body.root.position.y - FRAMES[rig.choice.legs].legs.pelvis + sunk;
    throws.rideForward = motion.leanForward;
    throws.rideSide = motion.leanSide;
  }

  /** Whether an arm has a weapon in its hand, to raise and point. */
  holds(side: Side): boolean {
    return this.choice[side]?.mount === 'hand';
  }

  /** The skin of whatever is in a slot, or null for an empty one. */
  skinOf(slot: MechSlot): Skin | null {
    if (slot === 'left' || slot === 'right' || slot === 'back')
      return this.parts[slot]?.skin ?? null;
    if (slot === 'legs' && this.under) return this.under.skin;
    return this.rig.skins[slot];
  }

  /** Bends an arm to suit the length and the hang of its weapon. */
  private holdArm(side: Side): void {
    const worn = this.choice[side];
    const carry = worn?.mount === 'hand' ? PART_FORMS[worn.form].carry : undefined;
    const arm = this.rig.motion.arms[side];
    arm.carry = carry ? this.rig.carryAngle(carry.reach) : REST_CARRY;
    arm.droop = carry?.droop ?? 0;
    arm.roll = carry?.roll ?? 1;
  }

  dispose(): void {
    for (const part of Object.values(this.parts)) part?.dispose();
    this.under?.dispose();
    this.rig.dispose();
  }
}
