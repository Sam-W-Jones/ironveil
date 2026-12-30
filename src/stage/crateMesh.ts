import { BufferAttribute, BufferGeometry, Mesh, Vector3, type Matrix4 } from 'three';
import type { Tuning } from '../config/tuning';
import type { PlaceId } from '../data/modelIds';
import type { Rect } from '../data/schemas';
import { BLOCK_SCALE } from './blocks';
import { numberOf } from './coverModel';
import { CoverSkin } from './coverSkin';
import { buildCrate, type CratePiece, type CrateShape } from './crateForms';
import { depthOf, type Space } from './space';

/** How many ways a crate of one size is drawn, and the most shapes kept for the rooms to come. */
const LOOKS = 3;
const MOST_SHAPES = 36;

/** Shapes, kept from room to room: each is a few lists of numbers, and never goes to the graphics card itself. */
const shapes = new Map<string, CrateShape>();

function shapeOf(rect: Rect, space: Space): CrateShape {
  const stretch = depthOf(space, 1);
  const seed = 1 + ((numberOf(rect) >>> 4) % LOOKS);
  const key = [rect.w, rect.h, space.plane, stretch, seed].join();
  let shape = shapes.get(key);
  if (!shape) {
    if (shapes.size >= MOST_SHAPES) shapes.clear();
    const [width, height] = [rect.w / BLOCK_SCALE, space.plane / BLOCK_SCALE];
    const depth = depthOf(space, rect.h) / BLOCK_SCALE;
    shape = buildCrate({ width, height, depth }, stretch, seed);
    shapes.set(key, shape);
  }
  return shape;
}

/** A crate's own stretch of the mesh. */
interface Stretch {
  readonly shape: CrateShape;
  /** Its first corner in the mesh. */
  readonly from: number;
  /** Where the middle of its foot is, in kit units. */
  readonly x: number;
  readonly z: number;
  /** What was last written there, so that a crate that has not changed costs nothing. */
  drawn: string;
}

const corner = new Vector3();
const facing = new Vector3();

/** All the crates of a room as one mesh, whatever state each is in. Only the stretch of one that changes is written again. */
export class CrateMesh {
  readonly mesh: Mesh<BufferGeometry>;
  private readonly skin: CoverSkin;
  private readonly stretches: readonly Stretch[];

  constructor(
    rects: readonly Rect[],
    tuning: Tuning,
    room: PlaceId,
    space: Space,
    shadow: boolean,
  ) {
    let count = 0;
    this.stretches = rects.map((rect): Stretch => {
      const shape = shapeOf(rect, space);
      const from = count;
      count += shape.shade.length;
      const x = (rect.x + rect.w / 2) / BLOCK_SCALE;
      return { shape, from, x, z: depthOf(space, rect.y + rect.h / 2) / BLOCK_SCALE, drawn: '' };
    });
    const geometry = new BufferGeometry();
    for (const name of ['position', 'normal', 'grain'] as const) {
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(count * 3), 3));
    }
    for (const name of ['shade', 'role'] as const) {
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(count), 1));
    }
    const [grain, role] = [geometry.getAttribute('grain'), geometry.getAttribute('role')];
    for (const { shape, from, x, z } of this.stretches) {
      (role.array as Float32Array).set(shape.role, from);
      for (let i = 0; i < shape.shade.length; i++) {
        corner.fromArray(shape.position, i * 3);
        grain.setXYZ(from + i, corner.x + x, corner.y, corner.z + z);
      }
    }
    this.skin = new CoverSkin(tuning, room, true);
    this.mesh = new Mesh(geometry, this.skin.material);
    this.mesh.castShadow = this.mesh.receiveShadow = shadow;
    // Its corners move, and most of a room's crates are in view.
    this.mesh.frustumCulled = false;
  }

  /** The pieces of one crate. */
  pieces(crate: number): readonly CratePiece[] {
    return this.stretches[crate].shape.pieces;
  }

  /**
   * Writes one crate's stretch, `light` times as bright as it was baked,
   * unless `key` says it is as it was. A piece with no pose is not drawn.
   */
  write(
    crate: number,
    key: string,
    light: number,
    poseOf: (piece: CratePiece, i: number) => Matrix4 | null,
  ): void {
    const own = this.stretches[crate];
    if (key === own.drawn) return;
    own.drawn = key;
    const { shape, from, x, z } = own;
    const lists = this.mesh.geometry.attributes as Record<string, BufferAttribute>;
    const { position, normal, shade } = lists;
    shape.pieces.forEach((piece, n) => {
      const pose = poseOf(piece, n);
      for (let i = piece.from; i < piece.to; i++) {
        const to = from + i;
        if (!pose) {
          position.setXYZ(to, x, 0, z);
          continue;
        }
        corner.fromArray(shape.position, i * 3).applyMatrix4(pose);
        facing.fromArray(shape.normal, i * 3).transformDirection(pose);
        position.setXYZ(to, corner.x + x, corner.y, corner.z + z);
        normal.setXYZ(to, facing.x, facing.y, facing.z);
        shade.setX(to, shape.shade[i] * light);
      }
    });
    for (const list of [position, normal, shade]) {
      list.addUpdateRange(from * list.itemSize, shape.shade.length * list.itemSize);
      list.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.skin.dispose();
  }
}
