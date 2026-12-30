import { Vector3, type BufferGeometry, type Matrix4 } from 'three';
import { finish, type InSteps } from './steps';

/** A piece where it stands while its model's occlusion is worked out. */
export interface PlacedPiece {
  readonly geometry: BufferGeometry;
  readonly place: Matrix4;
}

/** The ways each vertex looks for something in its way: 26, spread evenly over a sphere. */
const LOOKS = 26;

/** How far out it looks, in cells, and how much something found at each distance darkens it. */
const REACHES = [
  { cells: 2.2, weight: 1 },
  { cells: 3.6, weight: 0.8 },
  { cells: 5.4, weight: 0.55 },
  { cells: 8, weight: 0.3 },
] as const;

/** How many corners it shades, or triangles it copies, before it stops for breath: about half a millisecond's worth. */
const CORNERS_A_STEP = 150;
const TRIANGLES_A_STEP = 1500;

/** Empty cells kept round the grid, so that no look from the surface ever leaves it. */
const MARGIN = 10;

// A body takes over two million probes, so each number a probe needs is laid
// out flat beforehand: reading them from objects took twice as long.
const LOOK = new Float64Array(LOOKS * 3);
const PROBE = new Float64Array(LOOKS * REACHES.length * 3);
const WEIGHT = Float64Array.from(REACHES, ({ weight }) => weight);
for (let i = 0; i < LOOKS; i++) {
  const y = 1 - (2 * (i + 0.5)) / LOOKS;
  const r = Math.sqrt(1 - y * y);
  // Turning by the golden angle each time never lines two of them up.
  const turn = i * 2.39996;
  const look = [Math.cos(turn) * r, y, Math.sin(turn) * r];
  LOOK.set(look, i * 3);
  REACHES.forEach(({ cells }, j) =>
    PROBE.set(
      look.map((along) => along * cells),
      (i * REACHES.length + j) * 3,
    ),
  );
}

/**
 * Darkens every vertex by how boxed in it is, by multiplying its `shade`.
 * This is what sits a mech's plates into each other, and it costs nothing to
 * draw. It works from a coarse copy of the whole model in cubes `cell` wide,
 * so pieces shade each other. A `power` below 1 softens it.
 *
 * It changes the geometry in place, so run it once on each piece.
 */
export function occlude(pieces: readonly PlacedPiece[], cell?: number, power?: number): void {
  finish(occluding(pieces, cell, power));
}

/** The same, a little at a time. Nothing else may use the geometry until it is done. */
export function* occluding(pieces: readonly PlacedPiece[], cell = 0.11, power = 1): InSteps<void> {
  const placed = pieces.map(placedCorners);
  yield;
  const solid = new Voxels(placed, cell);
  yield* solid.fillAll(placed, cell);
  for (const { geometry, place } of pieces) yield* shadePiece(geometry, place, solid, cell, power);
}

const at = new Vector3();
const normal = new Vector3();

function* shadePiece(
  geometry: BufferGeometry,
  place: Matrix4,
  solid: Voxels,
  cell: number,
  power: number,
): InSteps<void> {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const shades = geometry.getAttribute('shade');
  const roles = geometry.getAttribute('role');
  // Triangles share corners, so each place and facing is worked out once a role.
  const known = new Map<number, number>();
  for (let i = 0; i < positions.count; i++) {
    at.fromBufferAttribute(positions, i).applyMatrix4(place);
    normal.fromBufferAttribute(normals, i).transformDirection(place);
    const key = cornerKey(roles.getX(i));
    let light = known.get(key);
    if (light === undefined) {
      light = Math.pow(1 - coverAt(solid, cell) * 0.93, 1.25 * power);
      known.set(key, light);
      if (known.size % CORNERS_A_STEP === 0) {
        // Whatever runs meanwhile may use `at` and `normal`, and is done with both by then.
        yield;
      }
    }
    shades.setX(i, shades.getX(i) * light);
  }
  shades.needsUpdate = true;
}

/** One number for `at` to a fiftieth of a unit, `normal` to a quarter, and the role. */
function cornerKey(role: number): number {
  const x = Math.trunc(at.x * 50);
  const y = Math.trunc(at.y * 50);
  const z = Math.trunc(at.z * 50);
  const facing =
    Math.trunc(normal.x * 4) * 0.1 +
    Math.trunc(normal.y * 4) * 0.013 +
    Math.trunc(normal.z * 4) * 0.0017;
  return ((role * 4001 + x) * 4001 + y) * 4001 + z + facing;
}

/** The share of what the vertex at `at` could see that is blocked, from 0 to 1. */
function coverAt(solid: Voxels, cell: number): number {
  const { x: nx, y: ny, z: nz } = normal;
  const { filled, lowX, lowY, lowZ, sizeY, sizeZ } = solid;
  // It starts a little off the surface, so that a plate never shades itself.
  const fromX = at.x / cell + nx * 0.9;
  const fromY = at.y / cell + ny * 0.9;
  const fromZ = at.z / cell + nz * 0.9;
  let blocked = 0;
  let total = 0;
  for (let i = 0; i < LOOKS; i++) {
    const facing = nx * LOOK[i * 3] + ny * LOOK[i * 3 + 1] + nz * LOOK[i * 3 + 2];
    if (facing < 0.15) continue;
    total += facing;
    for (let j = 0; j < WEIGHT.length; j++) {
      const p = (i * WEIGHT.length + j) * 3;
      const x = Math.round(fromX + PROBE[p]) - lowX;
      const y = Math.round(fromY + PROBE[p + 1]) - lowY;
      const z = Math.round(fromZ + PROBE[p + 2]) - lowZ;
      if (filled[(x * sizeY + y) * sizeZ + z] === 1) {
        blocked += facing * WEIGHT[j];
        break;
      }
    }
  }
  return blocked / total;
}

/** Which cubes of a grid hold some of a model's surface. The grid counts from its low corner. */
class Voxels {
  readonly filled: Uint8Array;
  readonly lowX: number;
  readonly lowY: number;
  readonly lowZ: number;
  readonly sizeY: number;
  readonly sizeZ: number;

  /** An empty grid, big enough for these corners. */
  constructor(placed: readonly Float64Array[], cell: number) {
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (const corners of placed) {
      for (let i = 0; i < corners.length; i++) {
        const axis = i % 3;
        if (corners[i] < low[axis]) low[axis] = corners[i];
        if (corners[i] > high[axis]) high[axis] = corners[i];
      }
    }
    const [lowX, lowY, lowZ] = low.map((at) => Math.round(at / cell) - MARGIN);
    const [highX, highY, highZ] = high.map((at) => Math.round(at / cell) + MARGIN);
    this.lowX = lowX;
    this.lowY = lowY;
    this.lowZ = lowZ;
    this.sizeY = highY - lowY + 1;
    this.sizeZ = highZ - lowZ + 1;
    this.filled = new Uint8Array((highX - lowX + 1) * this.sizeY * this.sizeZ);
  }

  /** Marks the cubes that these pieces' triangles pass through. */
  *fillAll(placed: readonly Float64Array[], cell: number): InSteps<void> {
    let done = 0;
    for (const corners of placed) {
      for (let i = 0; i < corners.length; i += 9) {
        this.fill(corners, i, cell);
        if (++done % TRIANGLES_A_STEP === 0) yield;
      }
    }
  }

  /**
   * Fills every cube a triangle passes through, by stepping over it in steps
   * shorter than a cube. Its corners are the nine numbers from `i` on.
   */
  private fill(p: Float64Array, i: number, cell: number): void {
    const [ax, ay, az] = [p[i], p[i + 1], p[i + 2]];
    const [bx, by, bz] = [p[i + 3], p[i + 4], p[i + 5]];
    const [cx, cy, cz] = [p[i + 6], p[i + 7], p[i + 8]];
    const longest = Math.sqrt(
      Math.max(
        (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2,
        (bx - cx) ** 2 + (by - cy) ** 2 + (bz - cz) ** 2,
        (cx - ax) ** 2 + (cy - ay) ** 2 + (cz - az) ** 2,
      ),
    );
    const steps = Math.min(60, Math.ceil((longest / cell) * 1.3));
    for (let s = 0; s <= steps; s++) {
      for (let t = 0; t <= steps - s; t++) {
        const u = s / steps;
        const v = t / steps;
        const w = 1 - u - v;
        const x = Math.round((ax * w + bx * u + cx * v) / cell) - this.lowX;
        const y = Math.round((ay * w + by * u + cy * v) / cell) - this.lowY;
        const z = Math.round((az * w + bz * u + cz * v) / cell) - this.lowZ;
        this.filled[(x * this.sizeY + y) * this.sizeZ + z] = 1;
      }
    }
  }
}

/** Every corner of a piece's triangles where it stands, three numbers each. */
function placedCorners({ geometry, place }: PlacedPiece): Float64Array {
  const positions = geometry.getAttribute('position');
  const corners = new Float64Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    at.fromBufferAttribute(positions, i).applyMatrix4(place);
    corners[i * 3] = at.x;
    corners[i * 3 + 1] = at.y;
    corners[i * 3 + 2] = at.z;
  }
  return corners;
}
