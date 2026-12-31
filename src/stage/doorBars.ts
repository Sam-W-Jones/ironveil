import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, type ColorRepresentation } from 'three';
import type { Rect } from '../data/schemas';
import type { Side } from '../sim/map';
import { BLOCK_SCALE } from './blocks';
import { addDoorBar, barTop, openingOf } from './doorBarForms';
import { runsAlongX } from './doorways';
import type { DoorSize } from './fixtureForms';
import { Prop } from './prop';
import { depthOf, type Space } from './space';

const SEED = 4430;

/** How far a bar sinks into the wall while it is drawn back, in blocks, and over how much of its slide. */
const SINK = 0.45;
const SINK_SHARE = 0.35;

/**
 * The two bars of a shut door, and the lamp where they meet. They slide out of
 * the posts and meet in the middle: from above a long dark bar with a step in
 * it, on any wall, whatever the light, and the lamp a small bright disc.
 */
export class DoorBars {
  readonly root = new Group();
  private readonly bars: readonly [Prop, Prop];
  private readonly lamp: Mesh<CylinderGeometry, MeshBasicMaterial>;
  private readonly along: boolean;
  private readonly travel: number;
  private readonly x: number;
  private readonly z: number;
  private readonly top: number;

  constructor(
    size: DoorSize,
    doorway: Rect,
    side: Side,
    space: Space,
    shadow: boolean,
    lampPx: number,
  ) {
    this.along = runsAlongX(side);
    this.travel = (openingOf(size) / 2 + 0.3) * BLOCK_SCALE;
    this.x = doorway.x + doorway.w / 2;
    this.z = depthOf(space, doorway.y + doorway.h / 2);
    this.bars = [
      new Prop(SEED, (kit) => addDoorBar(kit, size, -1), shadow),
      new Prop(SEED + 1, (kit) => addDoorBar(kit, size, 1), shadow),
    ];
    this.top = (barTop(size.height) + 0.02) * BLOCK_SCALE;
    this.lamp = new Mesh(
      new CylinderGeometry(lampPx, lampPx * 1.25, lampPx * 0.5, 10),
      new MeshBasicMaterial({ color: 0x000000 }),
    );
    this.lamp.position.set(this.x, this.top, this.z);
    this.root.add(this.bars[0].root, this.bars[1].root, this.lamp);
    this.place(0, 0);
    this.lamp.visible = false;
  }

  /**
   * Puts the bars `shut` of the way across (a little past 1 as they overshoot),
   * shaken by `rattle`, in pixels. The lamp shows from the time they meet,
   * `light` bright, in `colour`.
   */
  place(shut: number, rattle: number, light = 0, colour: ColorRepresentation = 0): void {
    const away = (1 - shut) * this.travel;
    const sink = SINK * BLOCK_SCALE * Math.min(1, Math.max(0, 1 - shut / SINK_SHARE));
    const gone = shut <= 0.004;
    this.bars.forEach(({ root }, i) => {
      const way = i === 0 ? -1 : 1;
      const slide = way * away + (i === 0 ? rattle : -rattle);
      root.position.set(
        this.x + (this.along ? slide : 0),
        -sink,
        this.z + (this.along ? 0 : slide),
      );
      root.visible = !gone;
    });
    const { material } = this.lamp;
    this.lamp.visible = shut >= 0.97 && light > 0.01;
    if (this.lamp.visible) material.color.set(colour).multiplyScalar(light);
  }

  dispose(): void {
    for (const bar of this.bars) bar.dispose();
    this.lamp.removeFromParent();
    this.lamp.geometry.dispose();
    this.lamp.material.dispose();
    this.root.removeFromParent();
  }
}
