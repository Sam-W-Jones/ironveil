import { Box3, BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3, type Object3D } from 'three';
import type { InSteps } from './steps';

/**
 * Breaks a baked shape into pieces, for a machine that comes apart. It breaks
 * between solids, such as two plates or a plate and a tube, so that each piece
 * looks whole. Only a solid too long for one piece, like a ring, is cut.
 */

export interface Shard {
  /** Some of the shape's own triangles. It shares their numbers, so it must never be disposed of. */
  readonly geometry: BufferGeometry;
  /** Its middle and how far it reaches each way, in the shape's own space. */
  readonly centre: Vector3;
  readonly half: Vector3;
}

/** Which solid each of a shape's triangles belongs to. Noted as it is baked. */
const solidsOf = new WeakMap<BufferGeometry, Uint32Array>();
export const noteSolids = (geometry: BufferGeometry, solids: Uint32Array): void => {
  solidsOf.set(geometry, solids);
};

/** How long a solid must be before it is cut, in model units: only a ring is. */
const TOO_LONG = 7;

/** Pieces, kept for as long as their shapes are: every copy of a machine shares them. */
const broken = new WeakMap<BufferGeometry, { count: number; shards: readonly Shard[] }>();

/** A mesh, and the pieces its shape breaks into. */
export interface Broken {
  readonly mesh: Mesh;
  readonly shards: readonly Shard[];
}

/**
 * Breaks everything that hangs on `root` into about `count` pieces, the most
 * from the largest shapes, and at least one from each. Lettering has none.
 */
export function* breaking(root: Object3D, count: number): InSteps<readonly Broken[]> {
  const meshes: { mesh: Mesh; reach: number }[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !solidsOf.has(node.geometry)) return;
    const { geometry } = node;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const size = (geometry.boundingBox ?? new Box3()).getSize(new Vector3());
    meshes.push({ mesh: node, reach: size.x + size.y + size.z });
  });
  const total = meshes.reduce((sum, { reach }) => sum + reach, 0);
  const all: Broken[] = [];
  for (const { mesh, reach } of meshes) {
    const share = Math.max(1, Math.round((count * reach) / total));
    all.push({ mesh, shards: shardsOf(mesh.geometry, share) });
    yield;
  }
  return all;
}

/** A baked shape's pieces: `count` of them, unless it has fewer solids. */
export function shardsOf(geometry: BufferGeometry, count: number): readonly Shard[] {
  const known = broken.get(geometry);
  if (known?.count === count) return known.shards;
  const solids = solidsOf.get(geometry);
  const shards = solids ? shatter(geometry, solids, count) : [];
  broken.set(geometry, { count, shards });
  return shards;
}

function shatter(geometry: BufferGeometry, solids: Uint32Array, count: number): Shard[] {
  const at = geometry.getAttribute('position') as BufferAttribute;
  const corner = new Vector3();
  const boxes = new Map<number, Box3>();
  solids.forEach((solid, triangle) => {
    let box = boxes.get(solid);
    if (!box) boxes.set(solid, (box = new Box3()));
    for (let i = triangle * 3; i < triangle * 3 + 3; i++) {
      box.expandByPoint(corner.fromBufferAttribute(at, i));
    }
  });
  const longest = (box: Box3): number => Math.max(...box.getSize(corner).toArray());
  const long = new Set([...boxes].filter(([, box]) => longest(box) > TOO_LONG).map(([s]) => s));
  const middles = new Map([...boxes].map(([solid, box]) => [solid, box.getCenter(new Vector3())]));
  // What a piece can form round: every solid's middle, and points along those that will be cut.
  const spots = [...middles].filter(([solid]) => !long.has(solid)).map(([, middle]) => middle);
  solids.forEach((solid, triangle) => {
    if (long.has(solid) && triangle % 40 === 0)
      spots.push(new Vector3().fromBufferAttribute(at, triangle * 3));
  });
  const seeds = spread(spots, count);
  const home = new Map([...middles].map(([solid, middle]) => [solid, nearest(seeds, middle)]));
  const corners: number[][] = seeds.map(() => []);
  solids.forEach((solid, triangle) => {
    const first = triangle * 3;
    const seed = long.has(solid)
      ? nearest(seeds, corner.fromBufferAttribute(at, first))
      : (home.get(solid) ?? 0);
    corners[seed].push(first, first + 1, first + 2);
  });
  return corners.filter((list) => list.length > 0).map((list) => shardOf(geometry, at, list));
}

function shardOf(from: BufferGeometry, at: BufferAttribute, corners: number[]): Shard {
  const box = new Box3();
  const corner = new Vector3();
  for (const i of corners) box.expandByPoint(corner.fromBufferAttribute(at, i));
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(from.attributes)) {
    geometry.setAttribute(name, attribute);
  }
  geometry.setIndex(new BufferAttribute(new Uint32Array(corners), 1));
  geometry.boundingBox = box;
  geometry.boundingSphere = box.getBoundingSphere(new Sphere());
  return {
    geometry,
    centre: box.getCenter(new Vector3()),
    half: box.getSize(new Vector3()).multiplyScalar(0.5),
  };
}

/** `count` of the points, or all if there are fewer, each as far as it can be from those before it. */
export function spread(points: readonly Vector3[], count: number): Vector3[] {
  const middle = new Vector3();
  for (const point of points) middle.addScaledVector(point, 1 / points.length);
  const gaps = points.map((point) => point.distanceToSquared(middle));
  const picked: Vector3[] = [];
  while (picked.length < Math.min(count, points.length)) {
    const next = points[gaps.indexOf(Math.max(...gaps))];
    if (picked.length === 0) gaps.fill(Infinity);
    points.forEach((point, i) => (gaps[i] = Math.min(gaps[i], point.distanceToSquared(next))));
    picked.push(next);
  }
  return picked;
}

/** Which of the points is nearest to `to`. */
export function nearest(points: readonly Vector3[], to: Vector3): number {
  let best = 0;
  points.forEach((point, i) => {
    if (point.distanceToSquared(to) < points[best].distanceToSquared(to)) best = i;
  });
  return best;
}
