import { Group } from 'three';
import { addMeshes, bake } from '../models/bake';
import { Kit } from '../models/kit';
import { Skin } from '../models/skin';
import { BLOCK_SCALE } from './blocks';

/** One thing standing in a room, drawn by code at the blocks' scale. It lights and dims through its skin. */
export class Prop {
  readonly root = new Group();
  readonly skin = new Skin();
  private readonly free: () => void;

  constructor(seed: number, draw: (kit: Kit) => void, shadow: boolean) {
    const kit = new Kit(seed);
    draw(kit);
    const baked = bake(kit);
    this.root.scale.setScalar(BLOCK_SCALE);
    addMeshes(baked, this.skin, this.root, { shadow, decals: false });
    this.free = () => baked.geometry.dispose();
  }

  dispose(): void {
    this.root.removeFromParent();
    this.skin.dispose();
    this.free();
  }
}
