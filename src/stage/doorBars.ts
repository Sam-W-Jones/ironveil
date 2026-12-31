import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type ColorRepresentation,
} from 'three';
import type { Rect } from '../data/schemas';
import type { Side } from '../sim/map';
import { BLOCK_SCALE } from './blocks';
import { addDoorBar, barLines, barTop, openingOf } from './doorBarForms';
import { runsAlongX } from './doorways';
import type { DoorSize } from './fixtureForms';
import { Prop } from './prop';
import { depthOf, type Space } from './space';

const SEED = 4430;

/** How far a bar sinks into the wall while it is drawn back, in blocks, and over how much of its slide. */
const SINK = 0.45;
const SINK_SHARE = 0.35;

/** How much of its light a line has while its bar is on the way: a dark groove. */
const UNLIT = 0.06;

/**
 * The two bars of a shut door, the lines of light along them, and the lamp
 * where they meet. They slide out of the posts and meet in the middle. The
 * light comes on as they do, all at once and in one colour, so that from above
 * a shut door is a lit line across its opening, on any wall.
 */
export class DoorBars {
  readonly root = new Group();
  private readonly bars: readonly [Prop, Prop];
  private readonly lamp: Mesh<CylinderGeometry, MeshBasicMaterial>;
  private readonly lines: Mesh<BoxGeometry, MeshBasicMaterial>[] = [];
  /** The lamp and the lines share it: they are one light. */
  private readonly light = new MeshBasicMaterial({ color: 0x000000 });
  private readonly along: boolean;
  private readonly travel: number;
  private readonly x: number;
  private readonly z: number;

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
    this.bars.forEach(({ root }, i) => {
      for (const { size: box, at } of barLines(size, i === 0 ? -1 : 1)) {
        const line = new Mesh(new BoxGeometry(...box), this.light);
        line.position.set(...at);
        root.add(line);
        this.lines.push(line);
      }
    });
    this.lamp = new Mesh(new CylinderGeometry(lampPx, lampPx * 1.25, lampPx * 0.5, 10), this.light);
    this.lamp.position.set(this.x, (barTop(size.height) + 0.02) * BLOCK_SCALE, this.z);
    this.root.add(this.bars[0].root, this.bars[1].root, this.lamp);
    this.place(0, 0, false);
  }

  /**
   * Puts the bars `shut` of the way across, shaken by `rattle`, in pixels.
   * Past 1 they have struck each other and spring back, as they cannot go
   * through. From when they have `met` the lamp and the lines are lit, `light`
   * bright, in `colour`.
   */
  place(
    shut: number,
    rattle: number,
    met: boolean,
    light = 0,
    colour: ColorRepresentation = 0,
  ): void {
    const away = Math.abs(1 - shut) * this.travel;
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
    this.lamp.visible = met;
    this.light.color.set(colour).multiplyScalar(met ? light : light * UNLIT);
  }

  dispose(): void {
    for (const bar of this.bars) bar.dispose();
    for (const { geometry } of this.lines) geometry.dispose();
    this.lamp.removeFromParent();
    this.lamp.geometry.dispose();
    this.light.dispose();
    this.root.removeFromParent();
  }
}
