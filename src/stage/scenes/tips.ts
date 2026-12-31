import { Matrix4, Mesh, Vector3 } from 'three';
import type { Part } from '../../models/part';

/** The ways in which a part's furthest point is looked for: along each axis, and between them. */
const WAYS: readonly Vector3[] = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) =>
    [-1, 0, 1].flatMap((z) => (x || y || z ? [new Vector3(x, y, z).normalize()] : [])),
  ),
);

const found = new WeakMap<Part, readonly Vector3[]>();
const inside = new Matrix4();
const onIt = new Matrix4();
const at = new Vector3();

/**
 * The points of a part that stick out the furthest, by its own axes: whatever
 * shape it has, one of them is all but the first of it to meet a floor. They
 * are looked for once, as it hangs then.
 */
export function tipsOf(part: Part): readonly Vector3[] {
  const kept = found.get(part);
  if (kept) return kept;
  const tips = WAYS.map(() => new Vector3());
  const far = WAYS.map(() => -Infinity);
  part.root.updateWorldMatrix(true, true);
  inside.copy(part.root.matrixWorld).invert();
  part.root.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return;
    const places = node.geometry.getAttribute('position');
    onIt.multiplyMatrices(inside, node.matrixWorld);
    for (let i = 0; i < places.count; i += 2) {
      at.fromBufferAttribute(places, i).applyMatrix4(onIt);
      WAYS.forEach((way, k) => {
        const reach = at.dot(way);
        if (reach <= far[k]!) return;
        far[k] = reach;
        tips[k]!.copy(at);
      });
    }
  });
  const all = tips.filter((_, k) => far[k]! > -Infinity);
  found.set(part, all);
  return all;
}

/**
 * The lowest point of a part in the world, into `to`. With `beyond`, only of
 * what lies that way from a place. False if there is nothing there.
 */
export function lowestTip(
  part: Part,
  to: Vector3,
  beyond?: { readonly from: Vector3; readonly way: Vector3 },
): boolean {
  part.root.updateWorldMatrix(true, false);
  let low = Infinity;
  for (const tip of tipsOf(part)) {
    at.copy(tip).applyMatrix4(part.root.matrixWorld);
    if (at.y >= low || (beyond && at.dot(beyond.way) <= beyond.from.dot(beyond.way))) continue;
    low = at.y;
    to.copy(at);
  }
  return low < Infinity;
}

/** The point of a part that is furthest from where it is held, in the world, into `to`. */
export function farTip(part: Part, to: Vector3): void {
  to.set(0, 0, 0);
  for (const tip of tipsOf(part)) if (tip.lengthSq() > to.lengthSq()) to.copy(tip);
  part.root.updateWorldMatrix(true, false);
  to.applyMatrix4(part.root.matrixWorld);
}
