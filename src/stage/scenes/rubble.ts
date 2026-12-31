import { Group, Quaternion, Vector3 } from 'three';
import type { Baked, MeshOptions } from '../../models/bake';
import { ROOF_PIECES } from '../../models/forms/scenery';
import { buildingPiece, hang } from '../../models/hung';
import { ModelRandom } from '../../models/random';
import { Skin } from '../../models/skin';
import { finish, type InSteps } from '../../models/steps';

/** How a piece falls: from how high, how fast, and how it hops and slides when it lands. In model units and seconds. */
const FALL = { gravity: 60, high: 44, hop: 0.2, slide: 2.4 };
/** How far over the floor the middle of a piece lies, and how far down it has to go to be under it. */
const LIES = 0.42;
const UNDER = 1.6;

let shapes: readonly Baked[] | null = null;

/** Builds the pieces of roof a little at a time. */
export function* buildingRubble(): InSteps<readonly Baked[]> {
  if (shapes) return shapes;
  const made: Baked[] = [];
  for (const [i, draw] of ROOF_PIECES.entries()) made.push(yield* buildingPiece(8200 + i, draw));
  return (shapes ??= made);
}

/** One piece, and its way down. */
interface Piece {
  readonly node: Group;
  /** Where it lands, from the mark, in model units; and when, in seconds. */
  readonly x: number;
  readonly z: number;
  readonly lands: number;
  readonly axis: Vector3;
  readonly turns: number;
  readonly lie: Quaternion;
  readonly scale: number;
  /** Whether it has struck the floor yet: that is told once. */
  struck: boolean;
}

/** Where a piece struck the floor, in model units from the mark, and how large it is. */
export interface Strike {
  readonly x: number;
  readonly z: number;
  readonly size: number;
}

const turned = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** Pieces of a roof coming down round the mark. Where each is follows from the time alone. */
export class Rubble {
  /** Stands at the mark. Scale it to model units. */
  readonly root = new Group();
  private readonly skin = new Skin();
  private readonly pieces: Piece[] = [];

  /** `count` pieces, the first landing at `from` and the last at `to`, no farther than `reach` from the mark. */
  constructor(
    count: number,
    from: number,
    to: number,
    reach: number,
    seed: number,
    options: MeshOptions,
  ) {
    const random = new ModelRandom(seed);
    const baked = finish(buildingRubble());
    this.skin.setTint('#a8a196');
    for (let i = 0; i < count; i++) {
      const shape = baked[i % baked.length];
      if (!shape) continue;
      const node = hang(shape, this.skin, this.root, options);
      const way = i * 2.4 + random.next() * 0.9;
      const far = reach * (0.42 + 0.58 * random.next());
      const share = count > 1 ? i / (count - 1) : 0;
      this.pieces.push({
        node,
        x: Math.cos(way) * far,
        z: Math.sin(way) * far,
        // Most of it comes with the mech, after the first few.
        lands: from + (to - from) * share ** 0.8,
        axis: new Vector3(
          random.next() - 0.5,
          random.next() - 0.5,
          random.next() - 0.5,
        ).normalize(),
        turns: 2 + random.next() * 4,
        lie: new Quaternion()
          .setFromAxisAngle(UP, random.next() * 6.28)
          .multiply(turned.setFromAxisAngle(new Vector3(1, 0, 0), (random.next() - 0.5) * 0.3)),
        scale: 0.75 + random.next() * 0.65,
        struck: false,
      });
    }
  }

  /** Puts every piece where it is at `time` seconds, with `gone` of it sunk into the floor. Tells `strike` of each that lands. */
  pose(time: number, gone: number, strike: (at: Strike) => void): void {
    const { gravity, high, hop, slide } = FALL;
    const long = Math.sqrt((2 * high) / gravity);
    this.root.visible = gone < 1;
    this.root.position.y = -gone * UNDER * this.root.scale.y;
    for (const piece of this.pieces) {
      const { node, x, z, lands, axis, turns, lie, scale } = piece;
      const t = time - lands;
      node.visible = t > -long;
      if (!node.visible) continue;
      node.scale.setScalar(scale);
      const flat = LIES * scale;
      if (t < 0) {
        const share = 1 + t / long;
        node.position.set(x, flat + high * (1 - share * share), z);
        node.quaternion.copy(turned.setFromAxisAngle(axis, t * turns)).multiply(lie);
        continue;
      }
      if (!piece.struck) {
        piece.struck = true;
        strike({ x, z, size: scale });
      }
      // It hops once, and slides a little farther out.
      const span = 0.34;
      const u = Math.min(1, t / span);
      const out = 1 + ((slide * (1 - (1 - u) ** 2)) / Math.max(1, Math.hypot(x, z))) * 0.5;
      node.position.set(x * out, flat + hop * high * 0.12 * 4 * u * (1 - u), z * out);
      node.quaternion.copy(turned.setFromAxisAngle(axis, 0.5 * u * (1 - u) * 4)).multiply(lie);
    }
  }

  /** Where the pieces lie, and how large each is, for the flat ones that take their place on the floor. */
  resting(): Strike[] {
    return this.pieces.map(({ node, scale }) => ({
      x: node.position.x,
      z: node.position.z,
      size: scale,
    }));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.skin.dispose();
  }
}
