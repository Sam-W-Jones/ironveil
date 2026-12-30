import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  PlaneGeometry,
  type Object3D,
} from 'three';
import type { Decal, Kit, Opening } from './kit';
import { roleIndex, type Role } from './roles';
import { noteSolids } from './shards';
import type { Skin } from './skin';

/** A finished piece, ready to draw any number of times: every copy shares its geometry. */
export interface Baked {
  /**
   * Triangles without an index. Beside `position` and `normal`, each vertex
   * has its `role`, as an index into `ROLES`, and its `shade`, a brightness
   * that carries the panel edges and the baked occlusion. shards.ts can
   * break it into pieces.
   */
  readonly geometry: BufferGeometry;
  readonly decals: readonly Decal[];
  readonly nozzles: readonly Opening[];
  readonly muzzles: readonly Opening[];
}

export interface MeshOptions {
  /** Whether the piece casts and catches shadows: yes unless false. */
  readonly shadow?: boolean;
  /** Whether its lettering is drawn: yes unless false. Lettering needs a DOM, and a draw call each. */
  readonly decals?: boolean;
}

/** Turns what a kit has drawn into one geometry. */
export function bake(kit: Kit): Baked {
  const buffers = [...kit.buffers];
  const vertices = buffers.reduce((sum, [, { shades }]) => sum + shades.length, 0);
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const shades = new Float32Array(vertices);
  const roles = new Float32Array(vertices);
  const solids = new Uint32Array(vertices / 3);
  let from = 0;
  for (const [role, buffer] of buffers) {
    const to = from + buffer.shades.length;
    positions.set(buffer.positions, from * 3);
    normals.set(buffer.normals, from * 3);
    shades.set(buffer.shades, from);
    roles.fill(roleIndex(role), from, to);
    solids.set(buffer.solids, from / 3);
    from = to;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('shade', new BufferAttribute(shades, 1));
  geometry.setAttribute('role', new BufferAttribute(roles, 1));
  noteSolids(geometry, solids);
  return { geometry, decals: kit.decals, nozzles: kit.nozzles, muzzles: kit.muzzles };
}

/** Hangs a piece on `to`, as one mesh for all of its triangles and one for each decal. */
export function addMeshes(
  baked: Baked,
  skin: Skin,
  to: Object3D,
  { shadow = true, decals = true }: MeshOptions = {},
): void {
  const mesh = new Mesh(baked.geometry, skin.material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  to.add(mesh);
  if (!decals) return;
  for (const { text, dark, place } of baked.decals) {
    const words = new Mesh(decalPlane(dark ? 'ink' : 'decal'), skin.letteringMaterial(text));
    words.matrixAutoUpdate = false;
    words.matrix.copy(place);
    words.receiveShadow = shadow;
    // The plate under it is what a pointer hits.
    words.raycast = () => {};
    to.add(words);
  }
}

const planes = new Map<Role, BufferGeometry>();

/** The unit square every decal of a role is drawn on, with the attributes a skin's shader reads. */
function decalPlane(role: Role): BufferGeometry {
  let plane = planes.get(role);
  if (!plane) {
    plane = new PlaneGeometry(1, 1);
    const count = plane.getAttribute('position').count;
    const index = roleIndex(role);
    plane.setAttribute('shade', new Float32BufferAttribute(new Float32Array(count).fill(1), 1));
    plane.setAttribute('role', new Float32BufferAttribute(new Float32Array(count).fill(index), 1));
    planes.set(role, plane);
  }
  return plane;
}
