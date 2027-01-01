import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  type Texture,
} from 'three';
import type { Tuning } from '../../config/tuning';
import { KEY_SIDE } from '../fightLights';

/** The floor's own picture, and how large the floor is, in stage pixels. */
export interface FloorPicture {
  readonly picture: Texture;
  readonly width: number;
  readonly depth: number;
}

/** One flat piece of floor, by its corners seen from above, in model units from the middle of them all. */
export interface SlabShape {
  readonly corners: readonly (readonly [x: number, z: number])[];
  readonly thick: number;
}

/**
 * The rings of corners a slab has: its top, a chipped line that catches the
 * light, and the broken side under that, which is in its own shade. How far
 * down each is, as a share of its thickness, and how bright: as its top is, or by so much of its edge.
 * The last is its underside, which is seen of one that stands or flies.
 */
const RINGS: readonly { readonly down: number; readonly edge?: number }[] = [
  { down: 0 },
  { down: 0, edge: 1 },
  { down: 0.13, edge: 1 },
  { down: 0.13, edge: 0.32 },
  { down: 1, edge: 0.14 },
  { down: 1, edge: 0.2 },
];
/** The ring its underside is drawn by. */
const UNDERSIDE = 5;
/** Which rings have a side between them. */
const SIDES = [
  [1, 2],
  [3, 4],
] as const;
/** The way to the light, well up. */
const LIT = KEY_SIDE.clone().setY(1.1).normalize();

const at = new Vector3();
const up = new Vector3();

/** How much brighter a slab is than the floor for having tipped toward the light, or darker for having tipped away. */
export const shadeOf = (pose: Matrix4, look: Tuning['sceneFloor']): number =>
  Math.max(0.35, 1 + look.tipped * (up.set(0, 1, 0).transformDirection(pose).dot(LIT) - LIT.y));

/**
 * Pieces of the floor, cut from its own picture, so that one that lies flat
 * cannot be told from the floor round it. All of them are one mesh, and each
 * is written where it is.
 */
export class Slabs {
  /** Its children's lengths are in model units: scale it, and stand it at the middle of them. */
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  /** The tint of the light on them all. */
  readonly tint = new Color(1, 1, 1);
  private readonly from: readonly number[];
  private readonly position: BufferAttribute;
  private readonly colour: BufferAttribute;

  /** `x`, `z` and `unit` say where the middle is on the stage, and how large a model unit is. */
  constructor(
    private readonly shapes: readonly SlabShape[],
    { picture, width, depth }: FloorPicture,
    x: number,
    z: number,
    unit: number,
    shadow: boolean,
  ) {
    const from: number[] = [];
    const index: number[] = [];
    const uv: number[] = [];
    let count = 0;
    for (const { corners } of shapes) {
      from.push(count);
      const n = corners.length;
      const under = count + UNDERSIDE * n;
      for (let i = 2; i < n; i++) {
        index.push(count, count + i, count + i - 1);
        index.push(under, under + i - 1, under + i);
      }
      for (let i = 0; i < n; i++) {
        // The sides have corners of their own, as they are lit otherwise.
        const next = (i + 1) % n;
        for (const [over, under] of SIDES) {
          const [a, b, c, d] = [over * n + i, over * n + next, under * n + i, under * n + next];
          index.push(count + a, count + b, count + c, count + b, count + d, count + c);
        }
      }
      const once = corners.flatMap(([cx, cz]) => [
        (x + cx * unit) / width,
        1 - (z + cz * unit) / depth,
      ]);
      RINGS.forEach(() => uv.push(...once));
      count += n * RINGS.length;
    }
    this.from = from;
    const geometry = new BufferGeometry();
    this.position = new BufferAttribute(new Float32Array(count * 3), 3);
    this.colour = new BufferAttribute(new Float32Array(count * 3), 3);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', this.colour);
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    geometry.setIndex(index);
    this.mesh = new Mesh(
      geometry,
      new MeshBasicMaterial({ map: picture, vertexColors: true, side: DoubleSide }),
    );
    this.mesh.position.set(x, 0, z);
    this.mesh.scale.setScalar(unit);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
  }

  /** Puts one slab where `pose` has it, about the middle of them all, `light` times as bright as the floor and its edges `edge` times. With null it is out of sight. */
  set(slab: number, pose: Matrix4 | null, light: number, edge: number): void {
    const { position, colour, tint } = this;
    const shape = this.shapes[slab];
    const from = this.from[slab];
    if (!shape || from === undefined) return;
    const { corners, thick } = shape;
    const n = corners.length;
    RINGS.forEach(({ down, edge: share }, ring) => {
      const shade = share === undefined ? light : edge * share;
      corners.forEach(([x, z], i) => {
        at.set(x, -thick * down, z);
        if (pose) at.applyMatrix4(pose);
        else at.set(0, -10, 0);
        const to = from + ring * n + i;
        position.setXYZ(to, at.x, at.y, at.z);
        colour.setXYZ(to, shade * tint.r, shade * tint.g, shade * tint.b);
      });
    });
    position.needsUpdate = colour.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
