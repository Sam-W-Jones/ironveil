import { addMeshes, type MeshOptions } from './bake';
import { bodyShapes } from './body';
import type { BodyChoice } from './frame';
import { Skeleton, BODY_PIECES, type BodyPiece } from './skeleton';
import { Skin } from './skin';

/** The parts of the game a body is made of. The arms belong to the core. */
export const BODY_SLOTS = ['core', 'legs', 'head'] as const;

export type BodySlot = (typeof BODY_SLOTS)[number];

/** Which game slot each piece belongs to, and so whose skin it wears. */
export const SLOT_OF_PIECE: Readonly<Record<BodyPiece, BodySlot>> = {
  pelvis: 'legs',
  torso: 'core',
  head: 'head',
  leftPauldron: 'core',
  leftUpperArm: 'core',
  leftForeArm: 'core',
  leftHand: 'core',
  rightPauldron: 'core',
  rightUpperArm: 'core',
  rightForeArm: 'core',
  rightHand: 'core',
  leftThigh: 'legs',
  leftShin: 'legs',
  leftFoot: 'legs',
  rightThigh: 'legs',
  rightShin: 'legs',
  rightFoot: 'legs',
};

/**
 * A mech's body: any core on any legs under any head, posed each frame. Add
 * `root` to a scene, scaled as it should be (a mech is about ten units tall)
 * and turned the way its legs face. Then set `motion` and call `pose`.
 * Parts go on `mounts`. Its shapes are shared, so a second mech costs only
 * its seventeen meshes.
 */
export class MechRig extends Skeleton {
  /** One for each slot, so that any can light up, flash or go dark alone. */
  readonly skins: Readonly<Record<BodySlot, Skin>> = {
    core: new Skin(),
    legs: new Skin(),
    head: new Skin(),
  };

  constructor(
    readonly choice: BodyChoice,
    options: MeshOptions = {},
  ) {
    super(choice);
    for (const piece of BODY_PIECES) {
      const slot = SLOT_OF_PIECE[piece];
      if (choice.four && slot === 'legs') continue;
      if (choice.headless && slot === 'head') continue;
      addMeshes(bodyShapes(choice[slot])[piece], this.skins[slot], this.nodes[piece], options);
    }
    this.pose(0, true);
  }

  /** Takes the body out of its scene and frees its skins. Parts still on it are the caller's to free. */
  dispose(): void {
    this.root.removeFromParent();
    for (const slot of BODY_SLOTS) this.skins[slot].dispose();
  }
}
