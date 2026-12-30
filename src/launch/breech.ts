import { Group, type Object3D } from 'three';
import type { Tuning } from '../config/tuning';
import { addMeshes, type Baked, type MeshOptions } from '../models/bake';
import { SIDE_SIGN, SIDES, type Side } from '../models/motion';
import { Skin } from '../models/skin';
import type { Act } from './acting';
import { Barrel, MOUTH } from './barrel';
import { shiver, span } from './curve';
import type { Look, Quirk } from './draw';
import * as kits from './railKits';
import * as sleds from './sledKits';
import type { Rider } from './rider';

/** Where the lamps hang, seen from the sled, for a camera on the mech's left: beside it, high and low. */
export const LAMP_AT: readonly (readonly [x: number, y: number, z: number])[] = [
  [8.2, 14.6, 5.4],
  [-8.2, 8.2, -4.6],
  [-8.2, 17.4, 6.2],
  [8.2, 7.6, -7],
];

/** How far open a claw stands, in radians. */
const OPEN = 1.45;
/** How far each outer door slides. */
const PARTED = 13.4;

/** Two claws that close on one side of a load. */
interface Clamp {
  readonly side: Side;
  readonly claws: readonly Object3D[];
}

/** A sled and what is on it. */
interface Sled {
  readonly root: Group;
  readonly clamps: readonly Clamp[];
}

/**
 * The breech and the barrel as three.js objects: the hall, the sled that is
 * clamped to your mech, the cradle that lowers it, the rings and the outer
 * doors. It is built once, from the mech's own size, and `pose` puts it as it
 * is at a moment. The look of the launch decides the little that differs.
 */
export class Breech {
  readonly root = new Group();
  readonly barrel = new Barrel();
  readonly sled: Sled;
  /** The second sled of an odd launch, or null. */
  readonly second: Sled | null;
  private readonly cradle = new Group();
  private readonly doors: readonly Group[];
  private readonly lens = new Skin();
  private readonly skins: Skin[] = [this.lens];
  private readonly shapes: Baked[] = [];

  constructor(
    rider: Rider,
    private readonly look: Look,
    private readonly quirk: Quirk | null,
    private readonly options: MeshOptions,
  ) {
    const { root } = this;
    const { side } = look;
    const paint = this.skin(0xa9aca0);
    const dim = this.skin(0x85887f);
    this.lens.glow = 1;
    // The hall lies the other way round for a camera on the other side.
    this.piece(kits.breechFloor(side === 1 ? -1 : 1), root, paint);
    this.piece(kits.breechWall(side === 1 ? -1 : 1), root, dim);
    this.piece(kits.breechBack(), root, dim, [0, 0, -50]);
    const gantry = this.keep(kits.gantry());
    for (const way of [1, -1] as const) {
      const node = this.piece(gantry, root, paint, [way * 11.4, 0, -1.5]);
      if (way < 0) node.rotation.y = Math.PI;
      if (this.clear(way)) node.position.x = way * 24;
      const far = this.piece(gantry, root, dim, [way * 24.6, 0, -27]);
      if (way < 0) far.rotation.y = Math.PI;
    }
    this.lamps(paint);
    this.sled = this.sledFor(rider, look.number, 0, paint);
    root.add(this.sled.root);
    this.second =
      quirk === 'second-sled'
        ? this.sledFor(rider, look.number + 1, -side * kits.SECOND, paint)
        : null;
    if (this.second) root.add(this.second.root);
    const { shoulder } = rider.size;
    this.piece(sleds.cradle(1.75), this.cradle, paint, [
      0,
      shoulder - 1.5,
      rider.size.behind - 0.4,
    ]);
    root.add(this.cradle, this.barrel.mesh);
    this.doors = ([1, -1] as const).map((way) =>
      this.piece(kits.outerDoor(way), root, dim, [0, 0, MOUTH]),
    );
  }

  private skin(tint: number): Skin {
    const skin = new Skin();
    skin.setTint(tint);
    this.skins.push(skin);
    return skin;
  }

  private keep(baked: Baked): Baked {
    this.shapes.push(baked);
    return baked;
  }

  private piece(
    baked: Baked,
    to: Object3D,
    skin: Skin,
    at: readonly [number, number, number] = [0, 0, 0],
  ): Group {
    if (!this.shapes.includes(baked)) this.keep(baked);
    const node = new Group();
    node.position.set(...at);
    addMeshes(baked, skin, node, { ...this.options, shadow: false });
    to.add(node);
    return node;
  }

  /** Whether the gantry on this side stands back: out of the camera's way, or out of a second sled's. */
  private clear(way: number): boolean {
    return way === this.look.side || this.quirk === 'second-sled';
  }

  private lamps(paint: Skin): void {
    const { body, lens } = kits.lamp();
    this.keep(body);
    this.keep(lens);
    const pole = this.keep(kits.lampPole());
    for (const [x, y, z] of LAMP_AT) {
      const at: [number, number, number] = [x * this.look.side, y, z];
      if (this.clear(Math.sign(at[0]))) this.piece(pole, this.root, paint, at);
      // Each leans in toward the sled.
      const lean = Math.sign(at[0]) * -0.75;
      for (const [baked, skin] of [
        [body, paint],
        [lens, this.lens],
      ] as const) {
        this.piece(baked, this.root, skin, at).rotation.z = lean;
      }
    }
  }

  /** A sled as large as what stands on it, with a clamp on each side of that. */
  private sledFor({ size }: Rider, number: number, x: number, paint: Skin): Sled {
    const root = new Group();
    root.position.x = x;
    const { left, right } = size.feet;
    const load = {
      half: Math.max(left.max.x, -right.min.x),
      front: Math.max(left.max.z, right.max.z),
      back: -Math.min(left.min.z, right.min.z),
    };
    this.piece(sleds.sled(load, number), root, paint);
    const claw = this.keep(sleds.claw());
    const clamps = SIDES.map((side): Clamp => {
      const { min, max } = size.feet[side];
      const outer = side === 'left' ? max.x : min.x;
      const reach = (max.z - min.z) / 2;
      const middle = (max.z + min.z) / 2;
      const claws = [-1, 1].map((end) => {
        const node = this.piece(claw, root, paint, [
          outer + SIDE_SIGN[side] * 0.32,
          0.12,
          middle + end * Math.max(0.55, reach * 0.52),
        ]);
        // Drawn for the left: the right one is turned about.
        if (side === 'right') node.rotation.y = Math.PI;
        return node;
      });
      return { side, claws };
    });
    return { root, clamps };
  }

  /** Puts everything where it is at a moment. `open` is how far the outer doors have parted, from 0 to 1. */
  pose(act: Act, open: number, tremble: number, time: number, look: Tuning['launchLight']): void {
    const shaken = shiver(time, 6) * tremble * 0.02;
    this.sled.root.position.set(0, shaken, act.z);
    for (const sled of [this.sled, this.second]) {
      for (const { side, claws } of sled?.clamps ?? []) {
        const shut = side === 'left' ? act.left : act.right;
        for (const claw of claws)
          claw.rotation.z = -OPEN * (1 - shut) + (shut >= 1 ? 0 : 0.05 * shut);
      }
    }
    // It takes the mech down, lets go backward, and is gone.
    const { cradle } = this;
    cradle.visible = act.cradle < 1;
    cradle.position.set(
      0,
      act.y + 34 * span(act.cradle, 0.22, 1) ** 1.5,
      -3.4 * span(act.cradle, 0, 0.3),
    );
    this.doors.forEach(
      (door, i) =>
        (door.position.x = (i === 0 ? 1 : -1) * PARTED * (this.quirk === 'doors-open' ? 1 : open)),
    );
    this.lens.setOwnLight(look.lampColour, 1);
    this.lens.heat = look.lens;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const skin of this.skins) skin.dispose();
    for (const { geometry } of this.shapes) geometry.dispose();
    this.barrel.dispose();
  }
}
