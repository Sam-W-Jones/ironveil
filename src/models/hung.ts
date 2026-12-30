import { Group, Matrix4, type Object3D } from 'three';
import { addMeshes, bake, type Baked, type MeshOptions } from './bake';
import { Kit } from './kit';
import { occluding } from './occlusion';
import type { Skin } from './skin';
import type { InSteps } from './steps';

/** Shapes a machine hangs on itself beside its body: a leg's pieces, a wheel, an arm. */

/** One piece, drawn once, and shaded on its own: what it hangs on moves under it. */
export function* buildingPiece(
  seed: number,
  draw: (kit: Kit) => void,
  mirror: 1 | -1 = 1,
): InSteps<Baked> {
  const kit = new Kit(seed);
  kit.at([0, 0, 0], 0, () => draw(kit), [mirror, 1, 1]);
  const shape = bake(kit);
  yield;
  yield* occluding([{ geometry: shape.geometry, place: new Matrix4() }], 0.1, 0.9);
  return shape;
}

/** A shape for each side: as drawn on the left, and mirrored on the right. */
export type Pair = readonly [left: Baked, right: Baked];

/** One piece, for the left and mirrored for the right. */
export function* buildingPair(seed: number, draw: (kit: Kit) => void): InSteps<Pair> {
  const left = yield* buildingPiece(seed, draw);
  return [left, yield* buildingPiece(seed, draw, -1)];
}

/** Hangs one copy of a shape on `to`, and gives the node that moves it. */
export function hang(shape: Baked, skin: Skin, to: Object3D, options: MeshOptions): Group {
  const node = new Group();
  addMeshes(shape, skin, node, options);
  to.add(node);
  return node;
}
