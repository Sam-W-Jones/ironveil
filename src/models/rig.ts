import { addMeshes, type MeshOptions } from './bake';
import { bodyShapes } from './body';
import type { LegJets } from './forms/legJets';
import { FRAMES, type BodyChoice } from './frame';
import type { Outlet } from './part';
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

/** One of the legs' thrusters, and the piece it is in. */
export interface LegJet extends Outlet {
  readonly piece: BodyPiece;
}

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

  /** The thrusters its two legs fly on, in its hips, calves and soles. */
  readonly jets: readonly LegJet[];
  readonly jetKind: LegJets;

  constructor(
    readonly choice: BodyChoice,
    options: MeshOptions = {},
  ) {
    super(choice);
    const jets: LegJet[] = [];
    for (const piece of BODY_PIECES) {
      const slot = SLOT_OF_PIECE[piece];
      if (choice.under && slot === 'legs') continue;
      if (choice.headless && slot === 'head') continue;
      const own = slot === 'legs' ? choice.jets : undefined;
      const shape = bodyShapes(choice[slot], own)[piece];
      const node = this.nodes[piece];
      addMeshes(shape, this.skins[slot], node, options);
      if (slot !== 'legs') continue;
      for (const nozzle of shape.nozzles) jets.push({ ...nozzle, node, piece });
    }
    this.jets = jets;
    this.jetKind = choice.jets ?? FRAMES[choice.legs].legs.jets;
    this.pose(0, true);
  }

  /** Takes the body out of its scene and frees its skins. Parts still on it are the caller's to free. */
  dispose(): void {
    this.root.removeFromParent();
    for (const slot of BODY_SLOTS) this.skins[slot].dispose();
  }
}
