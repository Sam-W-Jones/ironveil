import { Vector3 } from 'three';

/** A point or a size along x, y and z, written out by hand in a shape. */
export type Point = readonly [x: number, y: number, z: number];

/** One flat side of a hull. */
export interface HullFace {
  /** The way it faces, out of the hull. */
  readonly normal: Vector3;
  /** Its corners, as indices into the hull's points, counter-clockwise seen from outside. */
  readonly corners: readonly number[];
}

export interface Hull {
  readonly points: readonly Vector3[];
  readonly faces: readonly HullFace[];
}

/** How far a point may stray from a face's plane and still lie on it, in model units. */
const FLAT = 2e-3;

/** A hull corner laid flat on its face: which point it is and where it falls there. */
interface FlatCorner {
  readonly index: number;
  readonly x: number;
  readonly y: number;
}

/**
 * The convex hull of a small set of points: the shape you would get by
 * stretching a skin over them. Points in one plane share one face with many
 * corners, not a fan of triangles, so that a face can be panelled as one
 * plate. It tries every three points as a plane, which is slow for a cloud
 * but quick for the dozen points a plate has.
 */
export function hullFaces(raw: readonly Point[]): Hull {
  const points = raw.map(([x, y, z]) => new Vector3(x, y, z));
  const faces: (HullFace & { distance: number })[] = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      for (let k = j + 1; k < count; k++) {
        const normal = triangleCross(points[i], points[j], points[k]);
        if (normal.length() < 1e-5) continue;
        normal.normalize();
        const side = sideOf(points, normal, normal.dot(points[i]));
        if (!side) continue;
        const { distance, flat } = side;
        const known = faces.some(
          (f) => f.normal.dot(normal) > 0.9995 && Math.abs(f.distance - distance) < FLAT * 3,
        );
        if (!known) faces.push({ normal, distance, corners: outline(points, flat, normal) });
      }
    }
  }
  return { points, faces };
}

/**
 * Whether every point lies on one side of a plane, which makes it a face.
 * Turns `normal` to point outward, and gives the plane's distance and the
 * points lying on it. Null when points lie on both sides, or on neither.
 */
function sideOf(
  points: readonly Vector3[],
  normal: Vector3,
  distance: number,
): { distance: number; flat: number[] } | null {
  let above = 0;
  let below = 0;
  const flat: number[] = [];
  for (let m = 0; m < points.length; m++) {
    const height = normal.dot(points[m]) - distance;
    if (height > FLAT) above++;
    else if (height < -FLAT) below++;
    else flat.push(m);
    if (above && below) return null;
  }
  if (!above && !below) return null;
  if (above) {
    normal.negate();
    return { distance: -distance, flat };
  }
  return { distance, flat };
}

/** The outer corners of the points `flat` on a plane, in order around it. */
function outline(points: readonly Vector3[], flat: readonly number[], normal: Vector3): number[] {
  const u = points[flat[1]].clone().sub(points[flat[0]]).normalize();
  const w = normal.clone().cross(u);
  const corners = flat
    .map((index): FlatCorner => ({ index, x: points[index].dot(u), y: points[index].dot(w) }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  return [...halfOutline(corners), ...halfOutline([...corners].reverse())].map((c) => c.index);
}

/** One side of an outline, from the first corner to the last, which it leaves to the other side. */
function halfOutline(corners: readonly FlatCorner[]): FlatCorner[] {
  const half: FlatCorner[] = [];
  for (const corner of corners) {
    while (
      half.length > 1 &&
      turnOf(half[half.length - 2], half[half.length - 1], corner) <= 1e-6
    ) {
      half.pop();
    }
    half.push(corner);
  }
  half.pop();
  return half;
}

/** Above 0 when the path from `o` through `a` to `b` turns left. */
const turnOf = (o: FlatCorner, a: FlatCorner, b: FlatCorner): number =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** The normal of triangle `a`, `b`, `c`, as long as twice the triangle's area. */
export const triangleCross = (a: Vector3, b: Vector3, c: Vector3): Vector3 =>
  b.clone().sub(a).cross(c.clone().sub(a));

/**
 * A polygon with every edge moved inward by `distance`. A small polygon is
 * never moved past its middle: the distance is cut to a share of its size.
 */
export function inset(polygon: readonly Vector3[], normal: Vector3, distance: number): Vector3[] {
  const count = polygon.length;
  const middle = centre(polygon);
  let radius = Infinity;
  // The way each edge moves: along the face, away from the edge.
  const inward = polygon.map((p, i) => {
    const edge = polygon[(i + 1) % count].clone().sub(p).normalize();
    const way = normal.clone().cross(edge);
    radius = Math.min(radius, middle.clone().sub(p).dot(way));
    return way;
  });
  const step = Math.min(distance, radius * 0.45);
  return polygon.map((p, i) => {
    const before = inward[(i + count - 1) % count];
    const after = inward[i];
    const k = step / Math.max(0.35, 1 + before.dot(after));
    return p.clone().addScaledVector(before, k).addScaledVector(after, k);
  });
}

/** A flat polygon's area, below 0 when it runs clockwise seen from the way `normal` points. */
export function area(polygon: readonly Vector3[], normal: Vector3): number {
  const sum = new Vector3();
  for (let i = 1; i < polygon.length - 1; i++) {
    sum.add(triangleCross(polygon[0], polygon[i], polygon[i + 1]));
  }
  return sum.dot(normal) / 2;
}

/** The mean of a polygon's corners. */
export const centre = (polygon: readonly Vector3[]): Vector3 =>
  polygon.reduce((sum, p) => sum.add(p), new Vector3()).multiplyScalar(1 / polygon.length);

/**
 * The part of a polygon on one side of a line drawn across it: where
 * `across` · p is below `at` when `side` is 1, or above it when `side` is -1.
 */
export function clip(
  polygon: readonly Vector3[],
  across: Vector3,
  at: number,
  side: 1 | -1,
): Vector3[] {
  const kept: Vector3[] = [];
  const depth = (p: Vector3): number => (at - p.dot(across)) * side;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const da = depth(a);
    const db = depth(b);
    if (da >= 0) kept.push(a.clone());
    if (da * db < 0) kept.push(a.clone().lerp(b, da / (da - db)));
  });
  return kept;
}
