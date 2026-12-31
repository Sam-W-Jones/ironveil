import { Box3, Group, Mesh, PointLight, Vector3 } from 'three';
import { addMeshes, type Baked, type MeshOptions } from '../models/bake';
import { Mech, type MechChoice } from '../models/mech';
import { Skin } from '../models/skin';
import { LAMPS, PANELS, type Look, type Quirk } from './draw';
import { Air } from './bayAir';
import * as kits from './bayKits';
import type { Hung } from './shots';

/** Where the lamps hang: on the towers, high and low, front and back. */
const LAMP_AT: readonly (readonly [number, number, number])[] = [
  [8.6, 15.2, 3.1],
  [-8.6, 15.2, -3.1],
  [8.6, 5.2, -3.1],
  [-8.6, 5.2, 3.1],
];

/** How high the carriage the clamps swing from stands, and the hoist's beam. */
const CARRIAGE = 11.1;
const BEAM = 19.4;
/** How far above the deck the mech hangs: its soles. */
const HANG = 2.9;

/** One lamp: its glow and its light. */
export interface Lamp {
  readonly lens: Skin;
  readonly light: PointLight;
  /** How bright it is when lit, before any flicker. */
  readonly level: number;
  /** Whether it is out. */
  readonly out: boolean;
}

/** A clamp's moving parts. */
export interface Clamp {
  readonly arm: Group;
  readonly rod: Mesh;
  readonly pad: Group;
  readonly side: 1 | -1;
  /** From the pivot to the point it grips, and the way there. */
  readonly length: number;
  readonly yaw: number;
  readonly pitch: number;
}

/**
 * The launch bay as three.js objects: the deck and its hatch, two gantries, the clamps and hoist
 * that hold your mech, the lamps and the light from below. It builds them all once, from the
 * mech's own measure, and `pose` in bayPose.ts moves them. Nothing here is random: the launch's
 * look decides the little that differs.
 */
export class LaunchBay {
  readonly root = new Group();
  readonly mech: Mech;
  /** The mech and everything it hangs by, which sags, swings and falls together. */
  readonly holder = new Group();
  readonly hung: Hung;
  /** The hatch's two leaves, for +x and for -x. */
  readonly leaves: readonly Group[];
  /** The cold light along their seams. */
  readonly seam: Skin;
  readonly lamps: Lamp[] = [];
  readonly clamps: Clamp[] = [];
  readonly chain = new Group();
  readonly hookY: number;
  /** Where the chain hangs from. */
  readonly chainTop = BEAM - 1.7;
  readonly cold: PointLight;
  readonly below: PointLight;
  /** What the hatch lets up. */
  readonly air = new Air();
  /** The second cradle of an odd launch, or null. */
  readonly second: Group | null = null;
  private readonly skins: Skin[] = [];
  private readonly shapes: Baked[] = [];

  constructor(
    choice: MechChoice,
    readonly look: Look,
    readonly quirk: Quirk | null,
    options: MeshOptions,
  ) {
    this.mech = new Mech(choice, options);
    const { motion } = this.mech.rig;
    // It hangs by its head, its legs loose under it.
    motion.flight.air = 0.9;
    motion.flight.legs.left.dead = motion.flight.legs.right.dead = 1;
    this.mech.pose(0);
    const box = new Box3().setFromObject(this.mech.rig.root);
    const top = box.max.y + HANG;
    const shoulder = this.shoulderOf(1).y + HANG;
    this.hung = { top, shoulder, width: box.max.x - box.min.x };
    this.hookY = top + 0.35;
    this.seam = this.skin();
    this.seam.setOwnLight(0xbcd6ff, 1);
    this.seam.heat = 2.2;
    this.leaves = this.build(options);
    this.attach(options);
    this.second = quirk === 'second-cradle' ? this.secondCradle(options) : null;
    if (this.second) this.root.add(this.second);
    const { holder } = this;
    holder.position.set(0, this.hookY, 0);
    this.mech.rig.root.position.set(0, HANG - this.hookY, 0);
    holder.add(this.mech.rig.root);
    this.piece(kits.lug(), holder, [0, top - this.hookY + 0.1, 0.1], options);
    this.root.add(holder);
    [this.cold, this.below] = this.lights();
    this.root.add(this.air.group);
  }

  /** Where a shoulder's mount is, with the mech standing on the floor. */
  shoulderOf(side: 1 | -1): Vector3 {
    this.mech.rig.root.updateMatrixWorld(true);
    return this.mech.rig.mounts[side === 1 ? 'leftShoulder' : 'rightShoulder'].getWorldPosition(
      new Vector3(),
    );
  }

  private skin(tint?: number): Skin {
    const skin = new Skin();
    if (tint !== undefined) skin.setTint(tint);
    this.skins.push(skin);
    return skin;
  }

  private piece(
    baked: Baked,
    to: Group,
    at: readonly [number, number, number] = [0, 0, 0],
    options: MeshOptions = {},
    skin = this.skin(),
  ): Group {
    const node = new Group();
    node.position.set(...at);
    this.shapes.push(baked);
    addMeshes(baked, skin, node, { ...options, shadow: false });
    to.add(node);
    return node;
  }

  /** The deck, the wall, the hoist's beam, the towers and the hatch. Returns the hatch's leaves. */
  private build(options: MeshOptions): Group[] {
    const { root, look } = this;
    const paint = 0xb9bca8;
    this.piece(kits.deck(), root, [0, 0, 0], options, this.skin(0xa4a79a));
    this.piece(kits.wall(), root, [0, 0, -17], options, this.skin(0x8c8f84));
    this.piece(kits.hoist(), root, [0, BEAM, 0], options, this.skin(paint));
    // The hatch's two leaves, and the cold light along the seam of each.
    const shade = this.skin(0x9a9d92);
    const leaves = ([1, -1] as const).map((side) => {
      const leaf = this.piece(kits.leaf(side), root, [0, 0, 0], options, shade);
      this.piece(kits.seamLight(), leaf, [side * 0.16, 0, 0], options, this.seam);
      return leaf;
    });
    for (const side of [1, -1] as const) {
      const tower = this.piece(
        kits.tower(side, look.gantry),
        root,
        [0, 0, 0],
        options,
        this.skin(paint),
      );
      // Three panels in a row on the tower's face, one of which hangs open.
      for (let i = 0; i < PANELS; i++) {
        const door = new Group();
        const y = [2.1, 4.8, 13.4][i] ?? 2;
        door.position.set(side * 9.16, y, -1.5);
        door.rotation.y = i === look.open ? -side * 1.9 : 0;
        this.piece(kits.panelDoor(), door, [0, 0, 0], options, this.skin(paint));
        tower.add(door);
      }
    }
    this.lampsOn(options);
    return leaves;
  }

  private lampsOn(options: MeshOptions): void {
    const { look, quirk } = this;
    const { body, lens } = kits.lamp();
    LAMP_AT.forEach(([x, y, z], i) => {
      const group = new Group();
      group.position.set(x, y, z);
      this.root.add(group);
      this.piece(body, group, [0, 0, 0], options, this.skin(0xb9bca8));
      const skin = this.skin();
      skin.setOwnLight(0xffb468, 1);
      skin.heat = 0.6;
      this.piece(lens, group, [0, 0, 0], options, skin);
      const out = quirk === 'lamp-out' && i === look.gantry % LAMPS;
      const light = new PointLight(0xffa862, 0, 0, 2);
      light.position.set(x - Math.sign(x) * 0.9, y - 0.8, z);
      this.root.add(light);
      this.lamps.push({ lens: skin, light, level: look.lamps[i] ?? 1, out });
    });
  }

  /** The clamps and the hoist's chain, which need the mech's measure. */
  private attach(options: MeshOptions): void {
    const sleeve = kits.clampSleeve();
    const pad = kits.clampPad();
    const rod = kits.rod();
    const steel = this.skin(0xb9bca8);
    for (const side of [1, -1] as const) {
      const target = this.shoulderOf(side).add(new Vector3(side * 0.5, HANG - 0.5, 0));
      const pivot = new Vector3(side * 8.45, CARRIAGE, 0);
      const way = target.clone().sub(pivot);
      const length = way.length();
      const yaw = Math.atan2(-way.z, way.x);
      const pitch = Math.atan2(way.y, Math.hypot(way.x, way.z));
      const arm = new Group();
      arm.position.copy(pivot);
      this.root.add(arm);
      this.piece(sleeve, arm, [0, 0, 0], options, steel);
      const rodNode = this.piece(rod, arm, [2.7, 0, 0], options, steel);
      const padNode = this.piece(pad, arm, [length, 0, 0], options, steel);
      this.clamps.push({
        arm,
        rod: rodNode.children[0] as Mesh,
        pad: padNode,
        side,
        length,
        yaw,
        pitch,
      });
    }
    const { chain } = this;
    // From the trolley's block to the lug on the mech's head.
    this.piece(kits.chain(BEAM - 2.3 - this.hung.top), chain, [0, 0, 0], options, steel);
    chain.position.set(0, this.chainTop, 0);
    this.root.add(chain);
  }

  private secondCradle(options: MeshOptions): Group {
    const pivot = new Group();
    pivot.position.set(-this.look.side * 4.6, BEAM - 2, -6.5);
    const chain = this.piece(kits.chain(5.6), pivot, [0, 0, 0], options, this.skin(0xb9bca8));
    this.piece(kits.emptyCradle(), chain, [0, -6.4, 0], options, this.skin(0xb9bca8));
    return pivot;
  }

  /** The cold light from the hatch's edge, and the light that comes up when it opens. */
  private lights(): [PointLight, PointLight] {
    const cold = new PointLight(0xaecbff, 0, 0, 2);
    cold.position.set(0, 0.5, 4.1);
    const below = new PointLight(0xe6f0ff, 0, 0, 2);
    below.position.set(0, -1.2, 0);
    this.root.add(cold, below);
    return [cold, below];
  }

  dispose(): void {
    this.mech.dispose();
    for (const skin of this.skins) skin.dispose();
    this.root.removeFromParent();
    for (const { geometry } of this.shapes) geometry.dispose();
    this.air.dispose();
  }
}
