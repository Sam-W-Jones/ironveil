import type { Group, Object3D } from 'three';
import type { Baked, MeshOptions } from './bake';
import type { Point } from './hull';
import { buildingPiece, hang } from './hung';
import type { Kit } from './kit';
import { inTurn, type Outlet } from './part';
import { Skin } from './skin';
import { finish, type InSteps } from './steps';

/** An arm's shape, along +z from the point it turns about. Keep one object for each: the baked shape is kept against it. */
export interface ArmShape {
  readonly seed: number;
  readonly draw: (kit: Kit) => void;
  /** What slides back along it as it fires. */
  readonly slide?: (kit: Kit) => void;
}

/** How an arm stands. Turns are in radians. */
export interface ArmPose {
  /** Where it is hung on the body. */
  readonly at: Point;
  /** The way it points, from ahead toward the machine's left. */
  readonly yaw: number;
  /** How far its end is tipped up, and how far it is rolled about itself toward its own right. */
  readonly tip?: number;
  readonly roll?: number;
  /** Whether it is in use: its lamps are on, and shots leave it. */
  readonly ready?: boolean;
}

/** One arm, and how it stands in each stance of its machine. A stance past the last is the last. */
export interface MachineArm {
  readonly shape: ArmShape;
  readonly poses: readonly ArmPose[];
}

/** How a machine's arms go from one stance to the next. */
export interface ArmLook {
  /** How long they take to go about two thirds of the way, in seconds. */
  readonly time: number;
  /** How bright the lamps of those in use are, from 0 to 1. An attack about to come lights them fully. */
  readonly lamp: number;
}

/** What they do unless told: the stage has settings of its own. */
const ARM_LOOK: ArmLook = { time: 0.2, lamp: 0.4 };

interface ArmBaked {
  readonly arm: Baked;
  readonly slide: Baked | null;
}

const baked = new WeakMap<ArmShape, ArmBaked>();

function* buildingArm(shape: ArmShape): InSteps<ArmBaked> {
  const made = baked.get(shape) ?? {
    arm: yield* buildingPiece(shape.seed, shape.draw),
    slide: shape.slide ? yield* buildingPiece(shape.seed + 1, shape.slide) : null,
  };
  // Someone may have needed it, and built one of their own, in the meantime.
  const kept = baked.get(shape) ?? made;
  baked.set(shape, kept);
  return kept;
}

/** Builds the arms' shapes a little at a time, if they have not been. */
export function* buildingArms(arms: readonly MachineArm[]): InSteps<void> {
  for (const { shape } of arms) yield* buildingArm(shape);
}

interface Arm {
  readonly model: MachineArm;
  readonly node: Group;
  readonly slide: Group | null;
  readonly muzzles: readonly Outlet[];
  readonly skin: Skin;
}

/**
 * Arms that stand differently as their machine changes what it does: folded
 * away while they are not in use, and out while they are. Each has a skin of
 * its own that follows the body's, so that its lamps can light alone.
 */
export class Arms {
  readonly skins: readonly Skin[];
  private readonly arms: readonly Arm[];
  private stance = 0;

  constructor(models: readonly MachineArm[], body: Skin, on: Object3D, options: MeshOptions) {
    this.arms = models.map((model) => {
      const shape = baked.get(model.shape) ?? finish(buildingArm(model.shape));
      const skin = new Skin(body);
      const node = hang(shape.arm, skin, on, options);
      const slide = shape.slide ? hang(shape.slide, skin, node, options) : null;
      const muzzles = [
        ...shape.arm.muzzles.map((muzzle) => ({ ...muzzle, node })),
        ...(shape.slide?.muzzles ?? []).map((muzzle) => ({ ...muzzle, node: slide ?? node })),
      ];
      // Tipped about its own hinge, whichever way it points.
      node.rotation.order = 'YXZ';
      return { model, node, slide, muzzles, skin };
    });
    this.skins = this.arms.map(({ skin }) => skin);
    this.stand(0);
  }

  /** Where shots leave: the arms in use. */
  get muzzles(): readonly Outlet[] {
    return this.arms.filter(({ model }) => this.poseOf(model).ready).flatMap((arm) => arm.muzzles);
  }

  /** Where a volley leaves, by its number: from every arm in use at once, and from the barrels of each in turn. */
  volley(count: number): readonly Outlet[] {
    return this.arms
      .filter(({ model }) => this.poseOf(model).ready)
      .flatMap(({ muzzles }) => inTurn(muzzles, count));
  }

  /** Takes a stance at once. */
  stand(stance: number): void {
    this.move(stance, 1);
  }

  /** Goes on toward a stance for `dt` seconds. */
  pose(stance: number, dt: number, look: ArmLook = ARM_LOOK): void {
    this.move(stance, look.time > 0 ? 1 - Math.exp(-dt / look.time) : 1, look.lamp);
  }

  /** Slides what slides back by this many model units. */
  kick(back: number): void {
    for (const { slide } of this.arms) if (slide) slide.position.z = -back;
  }

  private move(stance: number, share: number, lamp = ARM_LOOK.lamp): void {
    this.stance = stance;
    for (const { model, node, skin } of this.arms) {
      const { at, yaw, tip = 0, roll = 0, ready = false } = this.poseOf(model);
      const { position, rotation } = node;
      position.x += (at[0] - position.x) * share;
      position.y += (at[1] - position.y) * share;
      position.z += (at[2] - position.z) * share;
      rotation.y += (yaw - rotation.y) * share;
      rotation.x += (-tip - rotation.x) * share;
      rotation.z += (roll - rotation.z) * share;
      if (ready) skin.boundGlow(lamp, Infinity);
      else skin.boundGlow(0, 0);
    }
  }

  private poseOf({ poses }: MachineArm): ArmPose {
    return poses[Math.min(this.stance, poses.length - 1)];
  }

  dispose(): void {
    for (const skin of this.skins) skin.dispose();
  }
}
