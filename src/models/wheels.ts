import { Group, type Object3D } from 'three';
import type { Baked, MeshOptions } from './bake';
import type { Point } from './hull';
import { buildingPair, hang, type Pair } from './hung';
import type { Kit } from './kit';
import type { MachineMotion } from './machine';
import type { Skin } from './skin';
import { finish, type InSteps } from './steps';

/** The wheels of a machine that has no legs. All of them are the same wheel, mirrored on the right. */
export interface MachineWheels {
  readonly seed: number;
  readonly radius: number;
  /** How far one can turn from straight ahead, to follow the way the ground goes under it, in radians. */
  readonly steer: number;
  /** Where each stands on the left, x out from the middle and z ahead. Each has a twin on the right. */
  readonly at: readonly { readonly x: number; readonly z: number }[];
  /** Drawn for the left about its own middle, with its axle along x and its outer face toward +x. */
  readonly draw: (kit: Kit) => void;
}

const baked = new WeakMap<MachineWheels, Pair>();

/** Builds the wheel a little at a time, if it has not been. */
export function* buildingWheels(wheels: MachineWheels): InSteps<Pair> {
  const shape = baked.get(wheels) ?? (yield* buildingPair(wheels.seed, wheels.draw));
  // Someone may have needed it, and built one of their own, in the meantime.
  const kept = baked.get(wheels) ?? shape;
  baked.set(wheels, kept);
  return kept;
}

/** Slower than this over the ground, in model units a second, a wheel stays turned the way it is. */
const STANDING = 0.6;
/** How long a wheel takes to swing about two thirds of the way to a new course, in seconds. */
const SWING = 0.05;

interface Wheel {
  readonly x: number;
  readonly z: number;
  /** Turns it to its course, and the piece on it that rolls. */
  readonly arm: Object3D;
  readonly tyre: Object3D;
}

/**
 * Wheels that roll as far as the ground goes by under them. Each turns to its
 * own course, so that a machine turning on the spot stands with its wheels
 * across its corners, and the two sides roll against each other.
 */
export class Wheels {
  private readonly wheels: readonly Wheel[];
  private yaw: number | null = null;

  constructor(
    private readonly model: MachineWheels,
    skin: Skin,
    root: Object3D,
    options: MeshOptions,
  ) {
    const [left, right] = baked.get(model) ?? finish(buildingWheels(model));
    this.wheels = model.at.flatMap(({ x, z }) =>
      (
        [
          [x, left],
          [-x, right],
        ] as const
      ).map(([side, shape]: readonly [number, Baked]) => {
        const arm = new Group();
        const at: Point = [side, model.radius, z];
        arm.position.set(...at);
        root.add(arm);
        return { x: side, z, arm, tyre: hang(shape, skin, arm, options) };
      }),
    );
  }

  /** Points them all ahead, for a machine set down at once. */
  land(): void {
    this.yaw = null;
    for (const { arm } of this.wheels) arm.rotation.y = 0;
  }

  /** Rolls on by `dt` seconds under a machine that moves as `motion` says. */
  roll({ yaw, vx, vz }: MachineMotion, dt: number): void {
    const last = this.yaw ?? yaw;
    this.yaw = yaw;
    if (dt <= 0) return;
    const turn = Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last)) / dt;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    // Its speed along its own left and ahead.
    const [side, ahead] = [vx * cos - vz * sin, vx * sin + vz * cos];
    const { steer, radius } = this.model;
    for (const { x, z, arm, tyre } of this.wheels) {
      const over = [side + turn * z, ahead - turn * x];
      const pace = Math.hypot(over[0], over[1]);
      if (pace > STANDING) {
        // It rolls backward rather than turn right round.
        const back = over[1] < 0 ? -1 : 1;
        const course = Math.atan2(over[0] * back, over[1] * back);
        const goal = Math.max(-steer, Math.min(steer, course));
        arm.rotation.y += (goal - arm.rotation.y) * (1 - Math.exp(-dt / SWING));
      }
      const along = over[0] * Math.sin(arm.rotation.y) + over[1] * Math.cos(arm.rotation.y);
      tyre.rotation.x = (tyre.rotation.x + (along / radius) * dt) % (Math.PI * 2);
    }
  }
}
