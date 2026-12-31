import { Vector4, type PerspectiveCamera, type Vector3 } from 'three';
import type { Rect } from '../../data/schemas';
import { depthOf, type Space } from '../space';

/**
 * Whether a block of cover stands in the way of a picture: one near to the
 * camera is a blank wall over a corner of it, however well its forms look
 * from where a fight is seen.
 */

/** The corners of a block, by which of x, y and z is at its far end, and its faces, seen from outside. */
const FACES = [
  [0, 4, 6, 2],
  [1, 3, 7, 5],
  [0, 1, 5, 4],
  [2, 6, 7, 3],
  [0, 2, 3, 1],
  [4, 5, 7, 6],
] as const;

const corners = Array.from({ length: 8 }, () => new Vector4());

/** What is inside each edge of the frame, and before the camera. */
const EDGES: readonly ((at: Vector4) => number)[] = [
  ({ w, z }) => w + z,
  ({ w, x }) => w + x,
  ({ w, x }) => w - x,
  ({ w, y }) => w + y,
  ({ w, y }) => w - y,
];

/** What part of the frame a block takes, from 0 to 1, had it nothing before it. */
export function shareOfFrame(rect: Rect, space: Space, camera: PerspectiveCamera): number {
  corners.forEach((corner, i) => {
    const x = rect.x + (i & 1 ? rect.w : 0);
    const y = rect.y + (i & 4 ? rect.h : 0);
    corner.set(x, i & 2 ? space.plane : 0, depthOf(space, y), 1);
    corner.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  });
  let sum = 0;
  for (const face of FACES) {
    let shape = face.map((i) => corners[i]);
    for (const inside of EDGES) shape = cut(shape, inside);
    // Those turned away have an area under 0, and are behind the others.
    sum += Math.max(0, areaOf(shape));
  }
  return sum / 4;
}

/** What is left of a flat shape inside one edge. */
function cut(shape: readonly Vector4[], inside: (at: Vector4) => number): Vector4[] {
  return shape.flatMap((from, i) => {
    const to = shape[(i + 1) % shape.length] ?? from;
    const [a, b] = [inside(from), inside(to)];
    const kept = a >= 0 ? [from] : [];
    if (a >= 0 !== b >= 0) kept.push(from.clone().lerp(to, a / (a - b)));
    return kept;
  });
}

/** The area of a shape on the screen, whose frame goes from -1 to 1 both ways. */
function areaOf(shape: readonly Vector4[]): number {
  let sum = 0;
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length] ?? a;
    sum += (a.x * b.y - b.x * a.y) / (a.w * b.w);
  });
  return sum / 2;
}

/** How far off a block is from a camera at its nearest, over the floor. */
export function distanceTo(rect: Rect, space: Space, { x, z }: Pick<Vector3, 'x' | 'z'>): number {
  const [near, far] = [depthOf(space, rect.y), depthOf(space, rect.y + rect.h)];
  const dx = Math.max(rect.x - x, 0, x - rect.x - rect.w);
  return Math.hypot(dx, Math.max(near - z, 0, z - far));
}
