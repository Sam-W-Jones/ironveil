import type { MeshOptions } from './bake';
import type { BodyChoice } from './frame';
import { REST_CARRY, SIDES, type Side } from './motion';
import { Part } from './part';
import { PART_FORMS, type PartId } from './partForms';
import { MechRig } from './rig';
import type { Skin } from './skin';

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
}

/** Whether two mechs would be built from the same shapes. */
export const sameMech = (a: MechChoice, b: MechChoice): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** A whole mech: a body with its weapons in its hands or on its shoulders and its back part on. */
export class Mech {
  readonly rig: MechRig;
  readonly parts: Readonly<Record<'left' | 'right' | 'back', Part | null>>;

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
    rig.pose(0, true);
  }

  /** Whether an arm has a weapon in its hand, to raise and point. */
  holds(side: Side): boolean {
    return this.choice[side]?.mount === 'hand';
  }

  /** The skin of whatever is in a slot, or null for an empty one. */
  skinOf(slot: MechSlot): Skin | null {
    if (slot === 'left' || slot === 'right' || slot === 'back')
      return this.parts[slot]?.skin ?? null;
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
    this.rig.dispose();
  }
}
