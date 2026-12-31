import { Group, Matrix4, Mesh, ShadowMaterial, type WebGLRenderer } from 'three';
import type { Tuning } from '../config/tuning';
import type { PlaceId } from '../data/modelIds';
import type { Rect } from '../data/schemas';
import { addMeshes, bake } from '../models/bake';
import { Kit } from '../models/kit';
import { occlude } from '../models/occlusion';
import { Skin } from '../models/skin';
import { fixedCover, type Arena } from '../sim/arena';
import { BLOCK_SCALE, type BlockSize } from './blocks';
import { CoverMesh } from './coverMesh';
import { coverGeometry } from './coverModel';
import { CoverSkin } from './coverSkin';
import { cutWall } from './doorways';
import { Floor } from './floor';
import { depthOf, type Space } from './space';
import { lightWalls, WALL_FORMS } from './wallForms';

/** The room's walls all come from this seed, so a room looks the same each time you enter it. */
const SEED = 1207;

/** How coarse a grid the walls' shading is worked out on, in the kit's units. */
const SHADE_CELL = 0.16;

/** What a room is made of. */
export interface RoomPlan {
  readonly arena: Arena;
  readonly place: PlaceId;
  /** Holes in the walls, where the doors are. */
  readonly doorways: readonly Rect[];
}

/**
 * The room: its floor, its walls as one mesh and its cover as another. Every
 * block stands exactly on its rectangle in the simulation and rises to the
 * bullets' plane, so its top is drawn where bullets stop. The bench and the
 * crates are solid too, but are drawn with the room's fixtures and by
 * crateActors.ts.
 */
export class RoomModel {
  readonly root = new Group();
  private readonly skin = new Skin();
  private readonly coverSkin: CoverSkin;
  private readonly cover: CoverMesh | null = null;
  private readonly shade = new ShadowMaterial({ opacity: 0.6 });
  private readonly floor: Floor;
  private readonly freeBlocks: () => void;

  constructor(
    renderer: WebGLRenderer,
    { arena, place, doorways }: RoomPlan,
    space: Space,
    tuning: Tuning,
    look: Tuning['floor'],
    floorScale: number,
    shadow: boolean,
  ) {
    const walls = arena.walls.flatMap((wall) => cutWall(wall, doorways));
    const cover = fixedCover(arena);
    const floor = { arena: { ...arena, walls, cover }, place, doorways };
    this.floor = new Floor(renderer, floor, space, look, floorScale);
    this.root.add(this.floor.mesh);
    if (shadow) {
      // The floor is a picture, which takes no light, so a clear sheet over it holds the shadows.
      const sheet = new Mesh(this.floor.mesh.geometry, this.shade);
      sheet.position.copy(this.floor.mesh.position).setY(0.2);
      sheet.receiveShadow = true;
      this.root.add(sheet);
    }

    lightWalls(this.skin, place, look);
    const kit = new Kit(SEED);
    for (const rect of walls) this.stand(kit, rect, space, WALL_FORMS[place]);
    const blocks = bake(kit);
    occlude([{ geometry: blocks.geometry, place: new Matrix4() }], SHADE_CELL, 0.7);
    const holder = new Group();
    holder.scale.setScalar(BLOCK_SCALE);
    addMeshes(blocks, this.skin, holder, { shadow, decals: false });
    this.coverSkin = new CoverSkin(tuning, place);
    const coverShape = coverGeometry(cover, place, space);
    if (coverShape) {
      this.cover = new CoverMesh(coverShape, this.coverSkin.material, cover, shadow);
      holder.add(this.cover.mesh);
    }
    this.root.add(holder);
    this.freeBlocks = () => {
      blocks.geometry.dispose();
      this.cover?.dispose();
    };
  }

  /** The floor's own picture. */
  get floorPicture() {
    return this.floor.picture;
  }

  /** Draws the room without the blocks that `leaves` names. */
  show(leaves: ((rect: Rect) => boolean) | null): void {
    this.cover?.show(leaves);
  }

  private stand(kit: Kit, rect: Rect, space: Space, add: (kit: Kit, size: BlockSize) => void) {
    const size: BlockSize = {
      width: rect.w / BLOCK_SCALE,
      height: space.plane / BLOCK_SCALE,
      depth: depthOf(space, rect.h) / BLOCK_SCALE,
    };
    const x = (rect.x + rect.w / 2) / BLOCK_SCALE;
    const z = depthOf(space, rect.y + rect.h / 2) / BLOCK_SCALE;
    kit.at([x, 0, z], 0, () => add(kit, size));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.floor.dispose();
    this.shade.dispose();
    this.skin.dispose();
    this.coverSkin.dispose();
    this.freeBlocks();
  }
}
