import { Box3, Group, Vector3 } from 'three';
import type { FormId, FrameId } from '../data/modelIds';
import { addMeshes, type MeshOptions } from './bake';
import { bodyShapes } from './body';
import type { LegJets } from './forms/legJets';
import type { UnderId } from './frame';
import { Part } from './part';
import { Machine } from './machine';
import { PART_FORMS } from './partForms';
import type { BodyPiece } from './skeleton';
import { Skin } from './skin';
import { UNDERS } from './under';

/** A part off its mech: a weapon or back part by its form, or a piece of a body. */
export type LooseChoice = (
  | { readonly form: FormId }
  /** What a mech can stand on in place of two legs. */
  | { readonly under: UnderId }
  | {
      readonly piece: 'core' | 'legs' | 'head';
      readonly frame: FrameId;
      /** What a pair of legs flies on. */
      readonly jets?: LegJets;
    }
) & {
  /** Whether it has the Veil's finish. */
  readonly veiled?: boolean;
};

/** The pieces that stand for a whole slot, each with where it sits beside the first. */
const PIECES: Readonly<
  Record<'core' | 'legs' | 'head', readonly (readonly [BodyPiece, number, number, number])[]>
> = {
  core: [
    ['torso', 0, 0, 0],
    ['leftPauldron', 1.75, 1.75, 0],
    ['rightPauldron', -1.75, 1.75, 0],
  ],
  legs: [
    ['leftShin', 0.85, 0, 0],
    ['rightShin', -0.85, 0, 0],
    ['leftFoot', 0.85, -2.4, 0],
    ['rightFoot', -0.85, -2.4, 0],
  ],
  head: [['head', 0, 0, 0]],
};

const box = new Box3();
const middle = new Vector3();

/**
 * One part on its own, for the floor of a room and for the close-up in the
 * refit bay. `root` turns about the part's middle, whatever shape it is, and
 * `size` is its longest side in model units.
 */
export class LoosePart {
  readonly root = new Group();
  readonly skin: Skin;
  readonly size: number;
  /** The part, if it is one with moving pieces. */
  readonly part: Part | null = null;
  private readonly legs: Machine | null = null;

  constructor(
    readonly choice: LooseChoice,
    options: MeshOptions = {},
  ) {
    const inner = new Group();
    if ('form' in choice) {
      this.part = new Part(PART_FORMS[choice.form].model, options);
      this.skin = this.part.skin;
      inner.add(this.part.root);
    } else if ('under' in choice) {
      this.legs = new Machine(UNDERS[choice.under], options);
      this.legs.land();
      this.skin = this.legs.skin;
      inner.add(this.legs.root);
    } else {
      this.skin = new Skin();
      const shapes = bodyShapes(choice.frame, choice.jets);
      for (const [piece, x, y, z] of PIECES[choice.piece]) {
        const node = new Group();
        node.position.set(x, y, z);
        addMeshes(shapes[piece], this.skin, node, options);
        inner.add(node);
      }
    }
    if (choice.veiled) this.skin.veil = 1;
    box.setFromObject(inner);
    box.getCenter(middle);
    inner.position.copy(middle).negate();
    const { x, y, z } = box.getSize(middle);
    this.size = Math.max(x, y, z);
    this.root.add(inner);
  }

  dispose(): void {
    this.root.removeFromParent();
    // A part's skin is its own to free, and so is the legs'.
    if (this.part) this.part.dispose();
    else if (this.legs) this.legs.dispose();
    else this.skin.dispose();
  }
}
