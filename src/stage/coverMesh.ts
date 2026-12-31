import { Mesh, type BufferGeometry, type Material } from 'three';
import type { Rect } from '../data/schemas';

type Leaves = (rect: Rect) => boolean;

/** A room's cover, drawn in one go. A scripted scene may leave some of its blocks out, with their shadows. */
export class CoverMesh {
  readonly mesh: Mesh<BufferGeometry, Material | Material[]>;
  /** Where each block's corners are in the shape. */
  private readonly stretches: BufferGeometry['groups'];
  /** Which are left out now: a letter for each block. */
  private drawn: string;

  constructor(
    /** Its groups are the blocks, in turn: see coverModel.ts. */
    private readonly geometry: BufferGeometry,
    private readonly material: Material,
    private readonly blocks: readonly Rect[],
    shadow: boolean,
  ) {
    this.stretches = [...geometry.groups];
    this.mesh = new Mesh(geometry, material);
    this.mesh.castShadow = this.mesh.receiveShadow = shadow;
    this.drawn = this.keyOf(null);
  }

  /** Draws all the blocks but those that `leaves` names. */
  show(leaves: Leaves | null): void {
    const key = this.keyOf(leaves);
    if (key === this.drawn) return;
    this.drawn = key;
    const { geometry, mesh, material } = this;
    geometry.clearGroups();
    this.stretches.forEach(({ start, count }, i) => {
      if (key[i] === '-') return;
      const last = geometry.groups.at(-1);
      // Those that follow each other are drawn as one.
      if (last && last.start + last.count === start) last.count += count;
      else geometry.addGroup(start, count, 0);
    });
    // One material takes no notice of the groups, and a list of them goes by them.
    mesh.material = key.includes('-') ? [material] : material;
  }

  private keyOf(leaves: Leaves | null): string {
    return this.blocks.map((block) => (leaves?.(block) ? '-' : '+')).join('');
  }

  dispose(): void {
    this.geometry.dispose();
  }
}
