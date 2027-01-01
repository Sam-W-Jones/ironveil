import type { Object3D } from 'three';
import type { DressId } from '../data/modelIds';
import type { MeshOptions } from './bake';
import { whipTips } from './bodyPose';
import { Dress, SOLES } from './dress';
import { FRAMES, type BodyChoice } from './frame';
import { CROUCH_DEPTH, Machine } from './machine';
import { REST_CARRY, SIDE_SIGN, SIDES, type Side } from './motion';
import { Part } from './part';
import { PART_FORMS, type PartId } from './partForms';
import { MechRig } from './rig';
import { Rock } from './rock';
import type { Mount } from './skeleton';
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
  /** A weapon on each arm, or a back part carried on that shoulder. */
  readonly left: ArmChoice | null;
  readonly right: ArmChoice | null;
  readonly back: PartId | null;
  /** An arm on the back, which stands on a rack over it, in place of `back`. */
  readonly rack?: PartId;
  /** A head that is a part of its own and not a piece of a body, on a body without one. */
  readonly helm?: PartId;
  /** An arm or a back part where the head would be, on a body without one. */
  readonly neck?: PartId;
  /** What the core, the legs and the head wear over their frames. */
  readonly dress?: Readonly<Partial<Record<'core' | 'legs' | 'head', DressId>>>;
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
  /** Carries its feet along with it, rather than have them step: in the air, or as it slides. */
  readonly carried?: boolean;
}

/** A step further than this in one pose is a new place. */
const JUMP = 15;
const NOWHERE: Ground = { x: 0, z: 0, yaw: 0 };
/** How far a full squat sinks a mech. */
const SQUAT = 0.42;
/** How far what it stands on tips toward the side that has given out, in radians. */
const TIPPED = 0.07;
const RADIANS = Math.PI / 180;

/** How big a part is on the neck or the rack, against the same one in a hand. */
const STAND_SIZE = 0.85;
/** The same for a back part anywhere but on the back, which it was made as wide as. */
const BACK_ELSEWHERE = 0.7;
/** How far out a shoulder holds one, clear of the neck. */
const SHOULDER_OUT = 0.5;
/** How far up a weapon is held over what is wider than two legs, 1 being level. Six have their hips where an elbow is, so there even an empty hand is held up. */
const HELD_UP = { quad: 0.7, six: 1, tracks: 0.7 };

/** The slots a part is hung in. A head is one of the body's own pieces, unless something stands in its place. */
export type HungSlot = 'left' | 'right' | 'back' | 'head';

/** A whole mech: a body with its weapons in its hands or on its shoulders and its back part on. */
export class Mech {
  readonly rig: MechRig;
  readonly parts: Readonly<Record<HungSlot, Part | null>>;
  /** What it stands on in place of the body's own two legs, or null. It chooses its own footholds, so `pose` has to know where it is. */
  readonly under: Machine | null;
  private readonly rock = new Rock();
  /** The heavy ones rock on what carries them. Four legs have always stood level. */
  private readonly rocks: boolean;
  private tipped = 0;
  private readonly dress: readonly Dress[];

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
      if (info.mount === 'back') {
        part.root.position.x += SIDE_SIGN[side] * SHOULDER_OUT;
        part.root.scale.setScalar(BACK_ELSEWHERE);
      }
      rig.mounts[`${side}${place}`].add(part.root);
      return part;
    };
    const hang = (form: PartId | null | undefined, mount: Mount): Part | null => {
      if (!form) return null;
      const info = PART_FORMS[form];
      const part = new Part(info.model, options);
      if (mount === 'neck' || mount === 'rack')
        part.root.scale.setScalar(info.mount === 'back' ? BACK_ELSEWHERE : STAND_SIZE);
      rig.mounts[mount].add(part.root);
      return part;
    };
    const back = hang(choice.back, 'back') ?? hang(choice.rack, 'rack');
    const head = hang(choice.helm, 'head') ?? hang(choice.neck, 'neck');
    this.parts = { left: arm('left'), right: arm('right'), back, head };
    for (const side of SIDES) this.holdArm(side);
    const { under } = choice.body;
    this.under = under ? new Machine(UNDERS[under], options) : null;
    this.rocks = under === 'six' || under === 'tracks';
    if (this.under) rig.root.add(this.under.root);
    this.under?.land();
    const { dress = {} } = choice;
    rig.soles = (dress.legs && SOLES[dress.legs]) ?? [];
    this.dress = (['core', 'legs', 'head'] as const).flatMap((slot) => {
      const id = dress[slot];
      return id ? [new Dress(id, rig.skins[slot], rig.nodes, options)] : [];
    });
    for (const slot of choice.veiled ?? []) {
      const skin = this.skinOf(slot);
      if (skin) skin.veil = 1;
    }
    rig.pose(0, true);
  }

  /**
   * Puts everything where the rig's motion says, `time` seconds into its
   * idle and `dt` after the last pose. Two legs follow the motion's walk or
   * its flight; anything else goes after the `ground` it is over. What the
   * frame wears moves by `pace`: 0 for a room that is held still.
   */
  pose(time: number, dt = 0, ground = NOWHERE, pace = 1): void {
    const { rig, under } = this;
    for (const each of this.dress) each.pose(dt * pace);
    // The hidden pair must not bob the body.
    if (under) {
      rig.motion.walk.stride = 0;
      this.poseUnder(under, time, dt, ground);
    }
    rig.pose(time);
    const { motion, skins } = rig;
    // An arm on the back is far too heavy to whip.
    const back = this.choice.back ? this.parts.back : null;
    whipTips(motion.body, motion.twist, motion.look, skins.head, back?.skin ?? null);
  }

  /** Puts what it stands on where it goes, before the body: that rides on it, and its hands reach from there. */
  private poseUnder(under: Machine, time: number, dt: number, ground: Ground): void {
    const { rig } = this;
    const { motion, root, body } = under;
    const { x, z, yaw, carried } = ground;
    if (carried || Math.hypot(x - motion.x, z - motion.z) > JUMP) {
      Object.assign(motion, { x, z, yaw, vx: 0, vz: 0 });
      under.land();
    } else if (dt > 0) {
      const settle = 1 - Math.exp(-dt / 0.05);
      motion.vx += ((x - motion.x) / dt - motion.vx) * settle;
      motion.vz += ((z - motion.z) / dt - motion.vz) * settle;
    }
    Object.assign(motion, { x, z, yaw });
    const { act, squat, seat, body: throws } = rig.motion;
    const { pelvis: usual } = FRAMES[rig.choice.legs].legs;
    const kneels = act?.hips.down ?? 0;
    // It goes down on its legs, and up with them.
    const up = Math.max(0, throws.shiftY);
    const sunk = squat * SQUAT + up - throws.shiftY;
    // What has given out lets that side down.
    const tips = under.limp && this.rocks;
    this.tipped += ((tips ? TIPPED : 0) - this.tipped) * Math.min(1, dt * 6);
    if (this.rocks) this.rock.step(motion.yaw, motion.vx, motion.vz, dt);
    const forward = this.rock.forward + throws.hullForward;
    const side = this.rock.side - this.tipped + throws.hullSide;
    // The hip frame tips with the body on it, or the waist would come off it.
    motion.leanForward = forward + (act ? act.hips.nod * RADIANS : 0);
    motion.leanSide = side + (act ? act.hips.tip * RADIANS : 0);
    motion.crouch = (sunk + kneels * under.model.height) / CROUCH_DEPTH;
    under.spread = act?.base.spread ?? 0;
    under.gather = act?.base.gather ?? 0;
    under.tuck = throws.tuck;
    under.carried = throws.carried > 0;
    under.behind = throws.strideBack;
    under.beside = throws.strideSide;
    under.pose(time, dt);
    // It hangs under the rig, which is already where it stands, and leaves the floor with it.
    root.position.set(throws.shiftX, up, throws.shiftZ);
    root.rotation.y = 0;
    // The core rides on this one's hips, which may be lower than those the rig was measured for, and goes over with it.
    seat.up = body.root.position.y - usual * (1 - kneels) + sunk;
    seat.forward = forward;
    seat.side = side;
  }

  /** Has what it stands on level and at rest, whatever it was doing: it is set down, or a scene takes it. */
  still(): void {
    this.rock.still();
    if (this.under) this.under.motion.vx = this.under.motion.vz = 0;
  }

  /** Whether an arm has a weapon in its hand, to raise and point. */
  holds(side: Side): boolean {
    return this.choice[side]?.mount === 'hand';
  }

  /** The part hung in a slot, or null for none, and for the body's own pieces. */
  partIn(slot: MechSlot): Part | null {
    return slot === 'core' || slot === 'legs' ? null : this.parts[slot];
  }

  /** The parts made for the back, wherever it wears them. */
  get packs(): readonly Part[] {
    const { choice, parts } = this;
    const worn = [
      [choice.back, parts.back],
      [choice.left?.form, parts.left],
      [choice.right?.form, parts.right],
      [choice.neck, parts.head],
    ] as const;
    return worn.flatMap(([form, part]) =>
      form && part && PART_FORMS[form].mount === 'back' ? [part] : [],
    );
  }

  /** What it stands on: each ankle, or the middle of each track on the floor. The first is on its left, the second on its right. */
  get feet(): readonly Object3D[] {
    const { leftFoot, rightFoot } = this.rig.nodes;
    const { under } = this;
    if (under?.tracks) return under.tracks.all.map(({ node }) => node);
    return under?.feet ?? [leftFoot, rightFoot];
  }

  /** The skin of whatever is in a slot, or null for an empty one. */
  skinOf(slot: MechSlot): Skin | null {
    if (slot === 'legs' && this.under) return this.under.skin;
    if (slot === 'left' || slot === 'right' || slot === 'back')
      return this.parts[slot]?.skin ?? null;
    return this.partIn(slot)?.skin ?? this.rig.skins[slot];
  }

  /** Bends an arm to suit the length and the hang of its weapon. */
  private holdArm(side: Side): void {
    const worn = this.choice[side];
    const carry = worn?.mount === 'hand' ? PART_FORMS[worn.form].carry : undefined;
    const arm = this.rig.motion.arms[side];
    arm.carry = carry ? this.rig.carryAngle(carry.reach) : REST_CARRY;
    arm.droop = carry?.droop ?? 0;
    arm.roll = carry?.roll ?? 1;
    const { under } = this.choice.body;
    arm.rest = under && (carry || under === 'six') ? HELD_UP[under] : 0;
  }

  dispose(): void {
    for (const part of Object.values(this.parts)) part?.dispose();
    this.under?.dispose();
    this.rig.dispose();
  }
}
