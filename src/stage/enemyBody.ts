import { Box3, type Group } from 'three';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { EnemyDef } from '../data/schemas';
import type { MeshOptions } from '../models/bake';
import { Machine } from '../models/machine';
import { machineOf, MACHINES } from '../models/machines';
import { Mech, MECH_SLOTS } from '../models/mech';
import { SIDES } from '../models/motion';
import type { Outlet } from '../models/part';
import { Skin } from '../models/skin';
import { closed, Footwork, turnBetween } from './footwork';
import { wearOf } from './wear';

/** Where an enemy is and faces now, in its model's own units and turns. */
export interface Standing {
  readonly x: number;
  readonly z: number;
  /** The way its body faces. */
  readonly yaw: number;
  /** The way it aims, for one whose head turns alone. */
  readonly aim: number;
  /** Whether it stays where it is, so that only its head turns. */
  readonly rooted: boolean;
  /** 0 to 1: sinks onto its legs, as before an attack. */
  readonly crouch: number;
}

/** What an enemy is drawn as, whether a machine or a mech: the actor tells it where to be and what to show. */
export interface EnemyBody {
  readonly root: Group;
  /** Every skin it wears, all of them its own. */
  readonly skins: readonly Skin[];
  /** What its front plate wears, for one that has a plate. */
  readonly plate: Skin | null;
  /** How tall it is, in model units, so that a sweep starts clear of its top. */
  readonly tall: number;
  readonly muzzles: readonly Outlet[];
  readonly nozzles: readonly Outlet[];
  /** Stands it somewhere at once, without walking there. */
  land(at: Standing): void;
  /** Moves on by `dt` seconds. */
  pose(at: Standing, time: number, dt: number, walk: Tuning['walk']): void;
  /** Slides its guns back by this many model units. */
  kick(back: number): void;
  castShadow(on: boolean): void;
  dispose(): void;
}

/** Leans no further than this into a run, or a low one would dig its nose into the floor. */
const MOST_LEAN = 0.22;

/** Names an enemy's model, so that one that is done with can be used again for another of its kind. */
export const bodyKey = ({ model }: EnemyDef): string =>
  'machine' in model ? model.machine : `mech:${model.mech}`;

export function makeBody({ model }: EnemyDef, content: Content, mesh: MeshOptions): EnemyBody {
  const machine = machineOf(model);
  if (machine) return new MachineBody(new Machine(MACHINES[machine], mesh));
  const build = 'mech' in model ? content.builds.get(model.mech) : undefined;
  if (!build) throw new Error('an enemy wears a build that is not in the game');
  return new MechBody(new Mech(wearOf(build.slots, content), mesh));
}

/** How tall something is, standing on the ground. It is measured once, as it is first made. */
const heightOf = (root: Group): number => new Box3().setFromObject(root).max.y + 0.5;

class MachineBody implements EnemyBody {
  readonly root: Group;
  readonly skins: readonly Skin[];
  readonly plate: Skin | null;
  readonly tall: number;
  readonly muzzles: readonly Outlet[];
  readonly nozzles: readonly Outlet[];

  constructor(private readonly machine: Machine) {
    const { root, skin, body } = machine;
    this.root = root;
    this.plate = body.shieldSkin;
    this.skins = this.plate ? [skin, this.plate] : [skin];
    this.muzzles = body.muzzles;
    this.nozzles = body.nozzles;
    machine.land();
    this.tall = heightOf(root);
  }

  land({ x, z, yaw }: Standing): void {
    const { motion } = this.machine;
    Object.assign(motion, { x, z, yaw, vx: 0, vz: 0, leanForward: 0, crouch: 0 });
    this.machine.land();
  }

  pose(at: Standing, time: number, dt: number, walk: Tuning['walk']): void {
    const { machine } = this;
    const { motion } = machine;
    if (dt > 0) {
      const settle = closed(dt, 0.05);
      motion.vx += ((at.x - motion.x) / dt - motion.vx) * settle;
      motion.vz += ((at.z - motion.z) / dt - motion.vz) * settle;
    }
    motion.x = at.x;
    motion.z = at.z;
    if (at.rooted && machine.body.moving.spin) {
      machine.drive.turn = turnBetween(motion.yaw, at.aim);
    } else {
      motion.yaw += turnBetween(motion.yaw, at.yaw) * closed(dt, walk.enemyTurnMs / 1000);
    }
    const forward = motion.vx * Math.sin(motion.yaw) + motion.vz * Math.cos(motion.yaw);
    motion.leanForward = Math.max(-MOST_LEAN, Math.min(MOST_LEAN, forward * 0.008));
    motion.crouch = at.crouch;
    machine.pose(time, dt);
  }

  kick(back: number): void {
    const { recoil } = this.machine.body.moving;
    if (recoil) recoil.node.position.z = recoil.restPosition.z - back;
  }

  castShadow(on: boolean): void {
    this.machine.castShadow(on);
  }

  dispose(): void {
    this.machine.dispose();
  }
}

/** A mech like yours, for the boss that is one. It walks as yours does. */
class MechBody implements EnemyBody {
  readonly root: Group;
  readonly skins: readonly Skin[];
  readonly plate = null;
  readonly tall = 13;
  readonly muzzles: readonly Outlet[];
  readonly nozzles: readonly Outlet[];
  private readonly feet = new Footwork();
  private casting = true;
  private x = 0;
  private z = 0;

  constructor(private readonly mech: Mech) {
    const { rig, parts } = mech;
    this.root = rig.root;
    this.skins = MECH_SLOTS.map((slot) => mech.skinOf(slot)).filter((skin) => skin !== null);
    this.muzzles = [parts.left, parts.right].flatMap((part) => part?.muzzles ?? []);
    this.nozzles = parts.back?.nozzles ?? [];
  }

  land({ x, z, yaw }: Standing): void {
    this.x = x;
    this.z = z;
    this.feet.yaw = yaw;
    this.stand();
  }

  pose(at: Standing, time: number, dt: number, walk: Tuning['walk']): void {
    const { mech, feet } = this;
    const { rig } = mech;
    const { motion } = rig;
    feet.step(
      motion,
      at.x - this.x,
      at.z - this.z,
      at.aim,
      dt,
      (direction) => rig.longestStride(direction),
      {
        cadence: walk.cadence,
        turnTime: walk.turnMs / 1000,
        lean: (walk.leanDeg * Math.PI) / 180,
        leanTime: walk.leanMs / 1000,
        hover: 0,
      },
    );
    this.x = at.x;
    this.z = at.z;
    motion.squat += (at.crouch * 0.5 - motion.squat) * closed(dt, 0.06);
    for (const side of SIDES) motion.arms[side].aim = mech.holds(side) ? 1 : 0;
    this.stand();
    mech.pose(time, dt, { x: this.x, z: this.z, yaw: feet.yaw });
  }

  private stand(): void {
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.feet.yaw;
  }

  kick(back: number): void {
    for (const side of SIDES) this.mech.rig.motion.arms[side].kick = back;
  }

  castShadow(on: boolean): void {
    if (on === this.casting) return;
    this.casting = on;
    this.root.traverse((node) => (node.castShadow = on));
  }

  dispose(): void {
    this.mech.dispose();
  }
}
