import { Group, Matrix4, Object3D, Vector3 } from 'three';
import { addMeshes, bake, type Baked, type MeshOptions } from './bake';
import { Footfalls, type Stand, type Stepping } from './footfalls';
import type { Point } from './hull';
import { Kit } from './kit';
import { layLeg, type LegBones } from './limb';
import { occlude } from './occlusion';
import { Part, partShapes, type PartModel } from './part';
import type { Skin } from './skin';

/** One leg: where its hip is on the body, and where its foot stands. */
export interface MachineLeg {
  readonly hip: Point;
  readonly stand: Stand;
}

/** The legs of a machine. All of them are the same leg, mirrored on the right. */
export interface MachineLegs {
  readonly seed: number;
  readonly bones: LegBones;
  /** How high the ankle is over the sole. */
  readonly ankle: number;
  readonly stepping: Stepping;
  readonly legs: readonly MachineLeg[];
  /** From the hip at the origin down to the knee, `length` below. Drawn for the left. */
  readonly thigh: (kit: Kit, length: number) => void;
  readonly shin: (kit: Kit, length: number) => void;
  /** From the ankle at the origin down to the sole, `height` below. */
  readonly foot: (kit: Kit, height: number) => void;
}

/**
 * A machine that is not one of the mechs: one body, whole, on legs of its
 * own or none. Every enemy is one. Its front is +z and its left +x, and its
 * lengths are in the mechs' units.
 */
export interface MachineModel {
  readonly body: PartModel;
  /** How high the body's origin rides over the ground. */
  readonly height: number;
  /** Null for one that floats. */
  readonly legs: MachineLegs | null;
}

interface LegShapes {
  readonly thigh: readonly [left: Baked, right: Baked];
  readonly shin: readonly [left: Baked, right: Baked];
  readonly foot: readonly [left: Baked, right: Baked];
}

const baked = new WeakMap<MachineLegs, LegShapes>();

/** A set of legs' shapes, built and shaded the first time they are asked for. */
function legShapes(legs: MachineLegs): LegShapes {
  let shapes = baked.get(legs);
  if (!shapes) {
    const pair = (number: number, draw: (kit: Kit) => void): readonly [Baked, Baked] => {
      const side = (mirror: 1 | -1): Baked => {
        const kit = new Kit(legs.seed + number);
        kit.at([0, 0, 0], 0, () => draw(kit), [mirror, 1, 1]);
        const shape = bake(kit);
        occlude([{ geometry: shape.geometry, place: new Matrix4() }], 0.1, 0.9);
        return shape;
      };
      return [side(1), side(-1)];
    };
    shapes = {
      thigh: pair(1, (kit) => legs.thigh(kit, legs.bones.thigh)),
      shin: pair(2, (kit) => legs.shin(kit, legs.bones.shin)),
      foot: pair(3, (kit) => legs.foot(kit, legs.ankle)),
    };
    baked.set(legs, shapes);
  }
  return shapes;
}

/** Builds a machine's shapes now, if they have not been, so that the first one appears at once. */
export function machineShapes({ body, legs }: MachineModel): void {
  partShapes(body);
  if (legs) legShapes(legs);
}

const hip = new Vector3();
const ankle = new Vector3();

/** How a machine is moving. Lengths are in model units, times in seconds, turns in radians. */
export interface MachineMotion {
  /** Where it stands on the ground. */
  x: number;
  z: number;
  yaw: number;
  /** Its speed over the ground, a second. */
  vx: number;
  vz: number;
  /** Tips its body: forward, and toward its left. */
  leanForward: number;
  leanSide: number;
  /** 0 to 1: sinks onto its legs, as under a blow or before a shot. */
  crouch: number;
}

/** One copy of a machine, walking or floating. Its shapes are shared; its skin is its own. */
export class Machine {
  /** Stands on the ground where the machine is. Add it to a scene scaled to model units. */
  readonly root = new Group();
  readonly body: Part;
  readonly skin: Skin;
  readonly motion: MachineMotion = {
    x: 0,
    z: 0,
    yaw: 0,
    vx: 0,
    vz: 0,
    leanForward: 0,
    leanSide: 0,
    crouch: 0,
  };
  private casting = true;
  private readonly falls: Footfalls | null;
  private readonly limbs: readonly { thigh: Object3D; shin: Object3D; foot: Object3D }[];

  constructor(
    readonly model: MachineModel,
    options: MeshOptions = {},
  ) {
    this.body = new Part(model.body, options);
    this.skin = this.body.skin;
    this.root.add(this.body.root);
    // It leans about its own feet, whichever way it faces.
    this.body.root.rotation.order = 'YXZ';
    const { legs } = model;
    this.falls =
      legs &&
      new Footfalls(
        legs.legs.map(({ stand }) => stand),
        legs.stepping,
      );
    this.limbs = (legs?.legs ?? []).map(({ stand }) => {
      const side = stand.x >= 0 ? 0 : 1;
      const shapes = legShapes(legs as MachineLegs);
      const hang = (shape: Baked): Group => {
        const node = new Group();
        addMeshes(shape, this.skin, node, options);
        this.root.add(node);
        return node;
      };
      return {
        thigh: hang(shapes.thigh[side]),
        shin: hang(shapes.shin[side]),
        foot: hang(shapes.foot[side]),
      };
    });
  }

  /** Whether it throws a shadow. One half printed or burnt away should not, since its shadow stays whole. */
  castShadow(on: boolean): void {
    if (on === this.casting) return;
    this.casting = on;
    this.root.traverse((node) => (node.castShadow = on));
  }

  /** Stands it at once where `motion` says, with every foot down. */
  land(): void {
    const { x, z, yaw } = this.motion;
    this.falls?.plant(x, z, yaw);
    this.pose(0, 0);
  }

  /** Moves on by `dt` seconds to where `motion` says, `time` seconds into its idle. */
  pose(time: number, dt: number): void {
    const { motion, model, root, body, falls } = this;
    if (dt > 0) falls?.step(motion.x, motion.z, motion.yaw, motion.vx, motion.vz, dt);
    root.position.set(motion.x, 0, motion.z);
    root.rotation.y = motion.yaw;
    // The body dips as feet leave the ground, and a floating one drifts up and down.
    let up = 0;
    if (falls) for (const foot of falls.feet) up = Math.max(up, foot.lift);
    const drift = falls ? Math.sin(time * 2.1) * 0.04 - up * 0.12 : Math.sin(time * 1.7) * 0.16;
    body.root.position.y = model.height + drift - motion.crouch * 0.8;
    body.root.rotation.set(motion.leanForward, 0, -motion.leanSide);
    if (falls && model.legs) this.poseLegs(model.legs, falls);
  }

  private poseLegs(legs: MachineLegs, falls: Footfalls): void {
    const { motion, body } = this;
    const sin = Math.sin(motion.yaw);
    const cos = Math.cos(motion.yaw);
    body.root.updateMatrix();
    legs.legs.forEach(({ hip: at }, i) => {
      const foot = falls.feet[i];
      const limb = this.limbs[i];
      hip.set(...at).applyMatrix4(body.root.matrix);
      // From the ground's directions to the body's own.
      const dx = foot.x - motion.x;
      const dz = foot.z - motion.z;
      ankle.set(dx * cos - dz * sin, foot.lift + legs.ankle, dx * sin + dz * cos);
      const out = Math.atan2(at[0], Math.max(0.6, Math.abs(at[2]) + 0.6)) * 0.35;
      layLeg(legs.bones, hip, ankle, out, limb.thigh, limb.shin);
      limb.foot.position.copy(ankle);
      limb.foot.rotation.set(foot.lift * 0.35, out, 0);
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    this.body.dispose();
  }
}
