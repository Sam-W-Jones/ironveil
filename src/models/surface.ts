import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Point } from './hull';
import type { Role } from './roles';

/** The triangles drawn in one role: three numbers a vertex, and one of brightness. */
export interface RoleBuffer {
  readonly positions: number[];
  readonly normals: number[];
  readonly shades: number[];
  /** Which solid each triangle belongs to: one number for every triangle. */
  readonly solids: number[];
}

/** The way a corner faces: three of them give a triangle a rounded look. */
export type CornerNormals = readonly [Vector3, Vector3, Vector3];

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);

// Reused for every triangle, of which a body has tens of thousands.
const corners = [new Vector3(), new Vector3(), new Vector3()];
const facings = [new Vector3(), new Vector3(), new Vector3()];
const edge = new Vector3();
const flatNormal = new Vector3();

/**
 * Where a kit's triangles collect, sorted by role, and the place the next
 * ones go. `at`, `both` and `along` move that place for the length of a
 * function, so a shape is written once, at the origin, and put anywhere.
 */
export class Surface {
  readonly buffers = new Map<Role, RoleBuffer>();
  /** From where a shape is written to where it goes in the piece. */
  protected place = new Matrix4();
  /** The solid being drawn, counted from 0: a plate, a tube, a bearing. A wreck comes apart between them. */
  protected solid = 0;

  /**
   * Runs `draw` with everything in it moved to `position`, turned by `turn`
   * (radians about x, y and z, or 0 for none) and scaled.
   */
  at(position: Point, turn: Point | 0, draw: () => void, scale: Point | number = 1): this {
    const [rx, ry, rz] = turn || [0, 0, 0];
    const size = typeof scale === 'number' ? new Vector3().setScalar(scale) : new Vector3(...scale);
    const rotation = new Quaternion().setFromEuler(new Euler(rx, ry, rz));
    this.within(new Matrix4().compose(new Vector3(...position), rotation, size), draw);
    return this;
  }

  /** Runs `draw` twice: with 1 as written, then with -1 mirrored to the other side of x = 0. */
  both(draw: (side: 1 | -1) => void): this {
    draw(1);
    return this.at([0, 0, 0], 0, () => draw(-1), [-1, 1, 1]);
  }

  /** Runs `draw` with its y axis laid from `a` toward `b`, starting at `a`, and gives it the length. */
  along(a: Point, b: Point, draw: (length: number) => void): this {
    const start = new Vector3(...a);
    const way = new Vector3(...b).sub(start);
    const length = way.length();
    const rotation = new Quaternion().setFromUnitVectors(UP, way.normalize());
    this.within(new Matrix4().compose(start, rotation, ONE), () => draw(length));
    return this;
  }

  private within(step: Matrix4, draw: () => void): void {
    const before = this.place;
    this.place = before.clone().multiply(step);
    draw();
    this.place = before;
  }

  /**
   * One triangle, counter-clockwise from outside, `shade` times as bright
   * as its role's colour. It is flat unless given the way each corner faces.
   */
  tri(role: Role, a: Vector3, b: Vector3, c: Vector3, shade = 1, normals?: CornerNormals): void {
    // A mirrored place turns triangles inside out, so two corners trade places.
    const [second, third] = this.place.determinant() < 0 ? [2, 1] : [1, 2];
    corners[0].copy(a).applyMatrix4(this.place);
    corners[second].copy(b).applyMatrix4(this.place);
    corners[third].copy(c).applyMatrix4(this.place);
    if (normals) {
      facings[0].copy(normals[0]).transformDirection(this.place);
      facings[second].copy(normals[1]).transformDirection(this.place);
      facings[third].copy(normals[2]).transformDirection(this.place);
    } else {
      edge.copy(corners[2]).sub(corners[0]);
      flatNormal.copy(corners[1]).sub(corners[0]).cross(edge).normalize();
    }
    const { positions, normals: ways, shades, solids } = this.bufferOf(role);
    solids.push(this.solid);
    for (let i = 0; i < 3; i++) {
      const p = corners[i];
      const n = normals ? facings[i] : flatNormal;
      positions.push(p.x, p.y, p.z);
      ways.push(n.x, n.y, n.z);
      shades.push(shade);
    }
  }

  /** A flat polygon, as a fan of triangles from its first corner. */
  poly(role: Role, polygon: readonly Vector3[], shade?: number): void {
    for (let i = 1; i < polygon.length - 1; i++) {
      this.tri(role, polygon[0], polygon[i], polygon[i + 1], shade);
    }
  }

  private bufferOf(role: Role): RoleBuffer {
    let buffer = this.buffers.get(role);
    if (!buffer) {
      buffer = { positions: [], normals: [], shades: [], solids: [] };
      this.buffers.set(role, buffer);
    }
    return buffer;
  }
}
