import { Box3, type Group } from 'three';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { EnemyDef } from '../data/schemas';
import type { MeshOptions } from '../models/bake';
import { CROUCH_DEPTH, Machine } from '../models/machine';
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
  /**
   * Sinks from however it last stood, `share` of the way to the floor: one that
   * floats comes down, and the rest go down on their legs. It goes by the share
   * alone, so any moment can be drawn again.
   */
  sag(share: number): void;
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

export function makeBody(def: EnemyDef, content: Content, mesh: MeshOptions): EnemyBody {
  const body = bodyOf(def, content, mesh);
  paintBody(body, def);
  return body;
}

function bodyOf({ model }: EnemyDef, content: Content, mesh: MeshOptions): EnemyBody {
  const machine = machineOf(model);
  if (machine) return new MachineBody(new Machine(MACHINES[machine], mesh));
  const build = 'mech' in model ? content.builds.get(model.mech) : undefined;
  if (!build) throw new Error('an enemy wears a build that is not in the game');
  return new MechBody(new Mech(wearOf(build.slots, content), mesh));
}

/** How much of its strength a light keeps between two beats. */
const BEAT_FLOOR = 0.45;

/** Paints a body as its data says, in the phase it is in, `time` seconds into the beat of its light. */
export function paintBody({ skins }: EnemyBody, { model }: EnemyDef, phase = 0, time = 0): void {
  const { tint, gloss, lit } = model;
  const light = lit[Math.min(phase, lit.length - 1)];
  const beat = light && light.beatHz > 0 ? 0.5 + 0.5 * Math.cos(time * light.beatHz * TAU) : 1;
  for (const skin of skins) {
    skin.setTint(tint);
    skin.setGloss(gloss);
    if (light)
      skin.setOwnLight(light.color, light.strength * (BEAT_FLOOR + (1 - BEAT_FLOOR) * beat));
    else skin.setOwnLight('#ffffff', 0);
  }
}

const TAU = Math.PI * 2;

/** How far one that has legs crouches as it comes apart, and how far any of them tips over. */
const LAST_CROUCH = 1.9;
const LAST_SQUAT = 2.6;
const LAST_LEAN = { forward: 0.2, side: 0.16 };
/** How far one that floats turns as it comes down, in radians. */
const LAST_TURN = 1.4;

class MachineBody implements EnemyBody {
  readonly root: Group;
  readonly skins: readonly Skin[];
  readonly plate: Skin | null;
  readonly tall: number;
  readonly muzzles: readonly Outlet[];
  readonly nozzles: readonly Outlet[];
  /** How far its lowest point is off the ground, for one that floats. */
  private readonly clearance: number;
  /** The time it was last posed at, and how it stood when it began to sag. */
  private time = 0;
  private stood: { crouch: number; forward: number; side: number; turn: number } | null = null;

  constructor(private readonly machine: Machine) {
    const { root, skin, body } = machine;
    this.root = root;
    this.plate = body.shieldSkin;
    this.skins = this.plate ? [skin, this.plate] : [skin];
    this.muzzles = body.muzzles;
    this.nozzles = body.nozzles;
    machine.land();
    // Measured once, standing on the ground.
    const { min, max } = new Box3().setFromObject(root);
    this.tall = max.y + 0.5;
    this.clearance = min.y;
  }

  land({ x, z, yaw }: Standing): void {
    const { motion, drive } = this.machine;
    Object.assign(motion, { x, z, yaw, vx: 0, vz: 0, leanForward: 0, leanSide: 0, crouch: 0 });
    drive.turn = undefined;
    this.stood = null;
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
    this.time = time;
    machine.pose(time, dt);
  }

  sag(share: number): void {
    const { machine } = this;
    const { motion, drive, body } = machine;
    const { spin } = body.moving;
    const stood = (this.stood ??= {
      crouch: motion.crouch,
      forward: motion.leanForward,
      side: motion.leanSide,
      turn: spin ? spin.node.rotation.y - spin.restRotation.y : 0,
    });
    // One that floats falls faster and faster, and its rings run down. Its crouch is in the machine's own measure.
    const floats = machine.model.legs === null;
    const down = floats ? share * share : share;
    const low = floats ? this.clearance / CROUCH_DEPTH : LAST_CROUCH;
    motion.crouch = stood.crouch + (low - stood.crouch) * down;
    motion.leanForward = stood.forward + (LAST_LEAN.forward - stood.forward) * down;
    motion.leanSide = stood.side + (LAST_LEAN.side - stood.side) * down;
    if (spin) drive.turn = stood.turn + LAST_TURN * (1 - (1 - share) ** 2);
    machine.pose(this.time, 0);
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
  /** The time it was last posed at, and how it stood when it began to sag. */
  private time = 0;
  private stood: { squat: number; forward: number; side: number } | null = null;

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
    this.stood = null;
    Object.assign(this.mech.rig.motion, { squat: 0, leanForward: 0, leanSide: 0 });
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
    this.time = time;
    this.stand();
    mech.pose(time, dt, { x: this.x, z: this.z, yaw: feet.yaw });
  }

  sag(share: number): void {
    const { mech, feet } = this;
    const { motion } = mech.rig;
    const stood = (this.stood ??= {
      squat: motion.squat,
      forward: motion.leanForward,
      side: motion.leanSide,
    });
    motion.squat = stood.squat + (LAST_SQUAT - stood.squat) * share;
    motion.leanForward = stood.forward + (LAST_LEAN.forward - stood.forward) * share;
    motion.leanSide = stood.side + (LAST_LEAN.side - stood.side) * share;
    this.stand();
    mech.pose(this.time, 0, { x: this.x, z: this.z, yaw: feet.yaw });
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
