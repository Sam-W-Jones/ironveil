import { Group, Object3D, Vector3 } from 'three';
import { Arms, buildingArms, type ArmLook, type MachineArm } from './arms';
import type { Baked, MeshOptions } from './bake';
import { Footfalls, type Stand, type Stepping } from './footfalls';
import type { Point } from './hull';
import { buildingPair, hang, type Pair } from './hung';
import type { Kit } from './kit';
import { layLeg, type LegBones } from './limb';
import { animateParts, type PartDrive } from './motion';
import { buildingPart, inTurn, Part, type Outlet, type PartModel } from './part';
import type { Skin } from './skin';
import { finish, type InSteps } from './steps';
import { buildingTracks, Tracks, type MachineTracks } from './tracks';
import { buildingWheels, Wheels, type MachineWheels } from './wheels';

/** One leg: where its hip is on the body, and where its foot stands. */
export interface MachineLeg {
  readonly hip: Point;
  readonly stand: Stand;
  /**
   * The way its toes point and its knee bends, in radians from straight ahead
   * toward the machine's left. Left out, it points ahead and a little out.
   */
  readonly toe?: number;
}

/** The legs of a machine. All of them are the same leg, mirrored on the right. */
export interface MachineLegs {
  readonly seed: number;
  readonly bones: LegBones;
  /** How high the ankle is over the sole. */
  readonly ankle: number;
  readonly stepping: Stepping;
  readonly legs: readonly MachineLeg[];
  /** Which of them gives out when the machine is `limp`. Left out, none does. */
  readonly drags?: number;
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
  /** Null for one that floats, unless it has one of the next three. */
  readonly legs: MachineLegs | null;
  readonly wheels?: MachineWheels;
  readonly tracks?: MachineTracks;
  /** Its body is fixed to the floor, and never moves. Only its `spin` piece turns, and sinks as it crouches. */
  readonly fixed?: boolean;
  /** Arms that stand differently in each of its stances. They ride on its `spin` piece, if it has one. */
  readonly arms?: readonly MachineArm[];
  /** The stance from which its `shield` piece is gone: it has fallen off. It never does if left out. */
  readonly shedsAt?: number;
  /** How much of the usual it tips by as it goes: 1 unless given. A long low one would dig in its nose. */
  readonly lean?: number;
  /** The other of a pair: the second is drawn as this one instead. */
  readonly second?: MachineModel;
}

/** Whether a machine hangs in the air, rather than stand on something. */
export const floats = ({ legs, wheels, tracks, fixed }: MachineModel): boolean =>
  !legs && !wheels && !tracks && !fixed;

type LegShapes = Readonly<Record<'thigh' | 'shin' | 'foot', Pair>>;

const baked = new WeakMap<MachineLegs, LegShapes>();

/** A set of legs' shapes, built and shaded now if they have not been. */
const legShapes = (legs: MachineLegs): LegShapes => baked.get(legs) ?? finish(buildingLegs(legs));

function* buildingLegs(legs: MachineLegs): InSteps<LegShapes> {
  const shapes = baked.get(legs) ?? {
    thigh: yield* buildingPair(legs.seed + 1, (kit) => legs.thigh(kit, legs.bones.thigh)),
    shin: yield* buildingPair(legs.seed + 2, (kit) => legs.shin(kit, legs.bones.shin)),
    foot: yield* buildingPair(legs.seed + 3, (kit) => legs.foot(kit, legs.ankle)),
  };
  // Someone may have needed them, and built a set of their own, in the meantime.
  const kept = baked.get(legs) ?? shapes;
  baked.set(legs, kept);
  return kept;
}

/** Builds a machine's shapes a little at a time, if they have not been, so that the first one appears at once. */
export function* buildingMachine(model: MachineModel): InSteps<void> {
  const { body, legs, wheels, tracks, arms, second } = model;
  yield* buildingPart(body);
  if (legs) yield* buildingLegs(legs);
  if (wheels) yield* buildingWheels(wheels);
  if (tracks) yield* buildingTracks(tracks);
  if (arms) yield* buildingArms(arms);
  if (second) yield* buildingMachine(second);
}

/** How far a full crouch sinks a machine. */
export const CROUCH_DEPTH = 0.8;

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
  /** Which of its stances its arms go to, from 0. */
  stance: number;
  /** For one fixed to the floor: how far what turns on it has gone down into it. */
  sunk: number;
}

/** How little a machine on wheels or tracks shivers over its engine. */
const SHIVER = 0.03;

/** How long feet that are carried take to come in under the body, in seconds. */
const DRAWN_IN = 0.03;

/** Where a foot is drawn up to: this far out from under its hip, and this far below it, as a share of where it stands. */
const UP_CLOSE = { out: 0.62, below: 0.5 } as const;

/** How high a foot that was spread lifts to step back in, against a step of its walk. */
const STEPS_IN = 0.8;
/** How far its knees turn upward for so far that its feet are spread. */
const KNEES_UP = 4;

/** Draws a foot up toward its hip. */
function drawnUp(foot: Vector3, joint: Vector3, share: number): void {
  foot.x += (joint.x - foot.x) * (1 - UP_CLOSE.out) * share;
  foot.z += (joint.z - foot.z) * (1 - UP_CLOSE.out) * share;
  foot.y += (joint.y - foot.y) * (1 - UP_CLOSE.below) * share;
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
    stance: 0,
    sunk: 0,
  };
  /** How its moving pieces are driven, beyond idling: change it at any time. */
  readonly drive: PartDrive = {};
  /** Whether what it stands on has given out: it drags a leg, or the tracks of its right side. */
  limp = false;
  /** How far its feet are drawn up under it, from 0 to 1, as in a leap: they no longer reach the floor. */
  tuck = 0;
  /** How much farther out than usual its feet are planted, and how far they have stepped back in from there, one set after the other. */
  spread = 0;
  gather = 0;
  /** Whether its feet go along under it as they are, rather than step: see `Footfalls.carry`. */
  carried = false;
  private wasX = 0;
  private wasZ = 0;
  /** How far all its feet are behind where they would be, and to its right of it, as when they all push at once. */
  behind = 0;
  beside = 0;
  private casting = true;
  private readonly arms: Arms | null;
  private readonly wheels: Wheels | null;
  /** Its tracks, and where its feet are, for whoever shows what they do to the floor. Null for one without. */
  readonly tracks: Tracks | null;
  readonly falls: Footfalls | null;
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
    const { legs, wheels, tracks, arms } = model;
    const { spin } = this.body.moving;
    this.arms = arms ? new Arms(arms, this.skin, spin?.node ?? this.body.root, options) : null;
    this.wheels = wheels ? new Wheels(wheels, this.skin, this.root, options) : null;
    this.tracks = tracks ? new Tracks(tracks, this.skin, this.root, options) : null;
    this.falls =
      legs &&
      new Footfalls(
        legs.legs.map(({ stand }) => stand),
        legs.stepping,
      );
    this.limbs = (legs?.legs ?? []).map(({ stand }) => {
      const side = stand.x >= 0 ? 0 : 1;
      const shapes = legShapes(legs as MachineLegs);
      const piece = (shape: Baked): Group => hang(shape, this.skin, this.root, options);
      return {
        thigh: piece(shapes.thigh[side]),
        shin: piece(shapes.shin[side]),
        foot: piece(shapes.foot[side]),
      };
    });
  }

  /** What its arms wear: skins that follow its own, but light alone. */
  get armSkins(): readonly Skin[] {
    return this.arms?.skins ?? [];
  }

  /** Its feet, in the order of its legs: none for one without legs. */
  get feet(): readonly Object3D[] {
    return this.limbs.map(({ foot }) => foot);
  }

  /** Where its shots leave now: its body's guns, and those of its arms that are in use. */
  get muzzles(): readonly Outlet[] {
    return this.arms ? [...this.body.muzzles, ...this.arms.muzzles] : this.body.muzzles;
  }

  /** Which of them flash for a volley, by its number. */
  volley(count: number): readonly Outlet[] {
    return [...inTurn(this.body.muzzles, count), ...(this.arms?.volley(count) ?? [])];
  }

  /** Slides its guns back by this many model units. */
  kick(back: number): void {
    const { recoil } = this.body.moving;
    if (recoil) recoil.node.position.z = recoil.restPosition.z - back;
    this.arms?.kick(back);
  }

  /** Whether it throws a shadow. One half printed or burnt away should not, since its shadow stays whole. */
  castShadow(on: boolean): void {
    if (on === this.casting) return;
    this.casting = on;
    this.root.traverse((node) => (node.castShadow = on));
  }

  /** Stands it at once where `motion` says, with every foot down. */
  land(): void {
    const { x, z, yaw, stance } = this.motion;
    this.falls?.plant(x, z, yaw);
    this.wheels?.land();
    this.tracks?.land(yaw);
    this.arms?.stand(stance);
    this.pose(0, 0);
  }

  /** Moves on by `dt` seconds to where `motion` says, `time` seconds into its idle. */
  pose(time: number, dt: number, armLook?: ArmLook): void {
    const { motion, model, root, body, falls, limp } = this;
    if (falls) falls.dragged = limp ? (model.legs?.drags ?? null) : null;
    if (this.tracks) this.tracks.seized = limp ? -1 : 0;
    const { x, z, yaw } = motion;
    if (dt > 0 && this.carried)
      falls?.carry(
        x,
        z,
        yaw,
        x - this.wasX,
        z - this.wasZ,
        Math.exp(-dt / DRAWN_IN),
        this.tuck > 0,
      );
    else if (dt > 0) falls?.step(x, z, yaw, motion.vx, motion.vz, dt);
    this.wasX = x;
    this.wasZ = z;
    root.position.set(motion.x, 0, motion.z);
    root.rotation.y = motion.yaw;
    animateParts(body, time, dt, 0.5, this.drive);
    this.arms?.pose(motion.stance, dt, armLook);
    this.wheels?.roll(motion, dt);
    this.tracks?.roll(motion, dt);
    if (model.fixed) {
      this.settle();
      return;
    }
    body.root.position.y = model.height + this.drift(time) - motion.crouch * CROUCH_DEPTH;
    body.root.rotation.set(motion.leanForward, 0, -motion.leanSide);
    if (falls && model.legs) this.poseLegs(model.legs, falls);
  }

  /** The body dips as feet leave the ground, shivers on wheels, and drifts up and down in the air. */
  private drift(time: number): number {
    if (this.wheels || this.tracks) return Math.sin(time * 31) * SHIVER;
    if (!this.falls) return Math.sin(time * 1.7) * 0.16;
    let up = 0;
    for (const foot of this.falls.feet) up = Math.max(up, foot.lift);
    return Math.sin(time * 2.1) * 0.04 - up * 0.12;
  }

  /** What stands on a base that never moves sinks and tips on it alone. */
  private settle(): void {
    const { motion, body, model } = this;
    const { spin } = body.moving;
    body.root.position.y = model.height;
    if (!spin) return;
    const { node, restPosition } = spin;
    node.position.y = restPosition.y - motion.crouch * CROUCH_DEPTH * 0.4 - motion.sunk;
    node.rotation.order = 'YXZ';
    node.rotation.x = motion.leanForward;
    node.rotation.z = -motion.leanSide;
  }

  private poseLegs(legs: MachineLegs, falls: Footfalls): void {
    const { motion, body } = this;
    const sin = Math.sin(motion.yaw);
    const cos = Math.cos(motion.yaw);
    body.root.updateMatrix();
    legs.legs.forEach(({ hip: at, stand, toe }, i) => {
      const foot = falls.feet[i];
      const limb = this.limbs[i];
      hip.set(...at).applyMatrix4(body.root.matrix);
      // From the ground's directions to the body's own.
      const dx = foot.x - motion.x;
      const dz = foot.z - motion.z;
      ankle.set(
        dx * cos - dz * sin - this.beside,
        foot.lift + legs.ankle,
        dx * sin + dz * cos - this.behind,
      );
      if (this.spread !== 0) {
        const come = Math.min(1, Math.max(0, this.gather * 2 - stand.set));
        const out = this.spread * (1 - come * come * (3 - 2 * come));
        ankle.x += stand.x * out;
        ankle.z += stand.z * out;
        ankle.y += Math.sin(Math.PI * come) * legs.stepping.height * STEPS_IN;
      }
      if (this.tuck > 0) drawnUp(ankle, hip, this.tuck);
      const out = toe ?? Math.atan2(at[0], Math.max(0.6, Math.abs(at[2]) + 0.6)) * 0.35;
      layLeg(legs.bones, hip, ankle, out, limb.thigh, limb.shin, this.spread * KNEES_UP);
      limb.foot.position.copy(ankle);
      limb.foot.rotation.set(foot.lift * 0.35, out, 0);
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    this.body.dispose();
    this.arms?.dispose();
  }
}
