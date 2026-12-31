import { Group, Vector3, type Object3D } from 'three';
import { actArm, actFoot, actTrunk, toePitch, toeTurn } from './act';
import { bendTrunk, swayArm, type Trunk } from './bodyPose';
import { FRAMES, handScale, type BodyChoice, type LegsSpec, type TorsoSpec } from './frame';
import {
  bobAt,
  createGait,
  createStep,
  cycleOf,
  footWidth,
  longestStride,
  measureGait,
  writeStep,
} from './gait';
import { hangLeg, type FootTurn } from './flight';
import { holdGun, levelGrip, type Reach } from './gunReach';
import { layLeg } from './limb';
import { createMotion, REST_CARRY, SIDE_SIGN, SIDES, type Motion, type Side } from './motion';

/** The rigid pieces of a body. Each is one mesh, plus its lettering. */
export const BODY_PIECES = [
  'pelvis',
  'torso',
  'head',
  'leftPauldron',
  'leftUpperArm',
  'leftForeArm',
  'leftHand',
  'rightPauldron',
  'rightUpperArm',
  'rightForeArm',
  'rightHand',
  'leftThigh',
  'leftShin',
  'leftFoot',
  'rightThigh',
  'rightShin',
  'rightFoot',
] as const;

export type BodyPiece = (typeof BODY_PIECES)[number];

/** How much of a flying mech's lean is in its hips: the rest is at its waist, which is all of it on the ground. */
const HIP_LEAN = 0.6;

/** Where parts are hung. Put a part's root in one and it moves with the body. */
export const MOUNTS = ['back', 'leftShoulder', 'rightShoulder', 'leftGrip', 'rightGrip'] as const;

export type Mount = (typeof MOUNTS)[number];

/** The parts of a leg and an arm a pose turns. */
interface Leg {
  readonly thigh: Object3D;
  readonly shin: Object3D;
  readonly foot: Object3D;
}
interface Arm {
  readonly shoulder: Object3D;
  readonly upper: Object3D;
  readonly fore: Object3D;
  readonly grip: Object3D;
  /** The same arm, as it is laid to a gun that is held where it aims. */
  readonly reach: Reach;
}

// Reused by every pose: ten mechs are posed each frame, and none may leave garbage behind.
const hip = new Vector3();
const ankle = new Vector3();
const hanging = new Vector3();
const hung: FootTurn = { pitch: 0, roll: 0 };
const gait = createGait();
const step = createStep();

/**
 * A mech's joints: three groups for each limb, hung on each other as the
 * body is, with its feet on the ground at height 0 and its face toward +z.
 * It holds no meshes, so a body can be posed before its shapes exist.
 */
export class Skeleton {
  readonly root = new Group();
  readonly nodes: Readonly<Record<BodyPiece, Group>>;
  readonly mounts: Readonly<Record<Mount, Group>>;
  /** What the body is doing. Change it, then call `pose`. */
  readonly motion: Motion = createMotion();
  private readonly torso: TorsoSpec;
  private readonly legs: LegsSpec;
  /** How far the arms hang out from this body, in radians: farther over wider legs than the core's own. */
  private readonly splay: number;
  private readonly armJoints: Readonly<Record<Side, Arm>>;
  private readonly legJoints: Readonly<Record<Side, Leg>>;
  /** What all of it but the root is hung on, so that it can be tipped about its waist: see bodyPose.ts. */
  private readonly trunk: Trunk;

  constructor(choice: BodyChoice) {
    const torso = (this.torso = FRAMES[choice.core].torso);
    const legs = (this.legs = FRAMES[choice.legs].legs);
    this.splay = torso.splay + spread(torso, FRAMES[choice.legs].torso);
    const whole = joint(this.root);
    const pelvis = joint(whole, 0, legs.pelvis);
    const chest = joint(pelvis, 0, legs.waist);
    const arm = (side: Side) => {
      const x = SIDE_SIGN[side];
      const shoulder = joint(chest, x * torso.shoulder[0], torso.shoulder[1]);
      const upper = joint(shoulder);
      const fore = joint(upper, 0, -torso.upperArm);
      const hand = joint(fore, 0, -torso.foreArm);
      const [mx, my, mz] = torso.shoulderMount;
      const mount = joint(shoulder, x * mx, my, mz);
      const held = 0.5 * handScale(torso);
      const grip = joint(hand, 0, -held);
      // The arm swings out before it swings forward.
      upper.rotation.order = 'YXZ';
      const bones = [torso.upperArm, torso.foreArm + held] as const;
      const reach: Reach = {
        shoulder,
        upper,
        fore,
        grip,
        mount,
        rests: mount.position.clone(),
        bones,
        side: x,
      };
      return { shoulder, upper, fore, hand, mount, grip, reach };
    };
    const leg = (): { thigh: Group; shin: Group; foot: Group } => ({
      thigh: joint(whole),
      shin: joint(whole),
      foot: joint(whole),
    });
    // A lean is in the legs' directions, so it has to be outside the twist.
    chest.rotation.order = 'XZY';
    const left = arm('left');
    const right = arm('right');
    const leftLeg = leg();
    const rightLeg = leg();
    this.nodes = {
      pelvis,
      torso: chest,
      head: joint(chest, 0, torso.neck, 0.12),
      leftPauldron: left.shoulder,
      leftUpperArm: left.upper,
      leftForeArm: left.fore,
      leftHand: left.hand,
      rightPauldron: right.shoulder,
      rightUpperArm: right.upper,
      rightForeArm: right.fore,
      rightHand: right.hand,
      leftThigh: leftLeg.thigh,
      leftShin: leftLeg.shin,
      leftFoot: leftLeg.foot,
      rightThigh: rightLeg.thigh,
      rightShin: rightLeg.shin,
      rightFoot: rightLeg.foot,
    };
    this.mounts = {
      back: joint(chest, ...torso.back),
      leftShoulder: left.mount,
      rightShoulder: right.mount,
      leftGrip: left.grip,
      rightGrip: right.grip,
    };
    this.trunk = {
      whole,
      pelvis,
      torso: chest,
      head: this.nodes.head,
      back: this.mounts.back,
    };
    this.armJoints = { left, right };
    this.legJoints = { left: leftLeg, right: rightLeg };
  }

  /**
   * How far to bend an elbow (`carry`) for a weapon reaching `length` past
   * the hand, so that it hangs without touching the ground.
   */
  carryAngle(length: number): number {
    const { torso, legs } = this;
    const shoulder = legs.pelvis + legs.waist + torso.shoulder[1];
    const grip = shoulder - torso.upperArm - torso.foreArm * 0.8 - 0.85;
    return Math.min(1, Math.max(REST_CARRY, Math.acos(Math.min(1, grip / length))));
  }

  /** The most ground these legs cover in one cycle, walking in `direction`, without a foot sliding. */
  longestStride(direction = 0): number {
    return longestStride(this.legs, direction);
  }

  /**
   * Puts every joint where `motion` says, `time` seconds into the idle's
   * slow breathing. `still` leaves the breathing out, for a rest pose and
   * for players who asked for less movement.
   */
  pose(time: number, still = false): void {
    const { motion } = this;
    const breath = still ? 0 : Math.sin(time * 1.25);
    measureGait(gait, this.legs, motion.walk);
    this.poseTrunk(time, breath, still);
    if (motion.act) actTrunk(motion.act, this.legs, this.torso, this.nodes);
    bendTrunk(this.trunk, motion.body, motion.twist);
    for (const side of SIDES) this.poseArm(side, breath);
    this.nodes.pelvis.updateMatrix();
    for (const side of SIDES) this.poseLeg(side);
  }

  /** How far through a step forward the left leg is: 1 out in front, -1 out behind, 0 standing. */
  private strideSwing(): number {
    const { phase, direction } = this.motion.walk;
    return Math.cos(phase) * Math.cos(direction) * gait.gather;
  }

  private poseTrunk(time: number, breath: number, still: boolean): void {
    const { motion, legs, nodes } = this;
    const { squat, walk, flight, seat } = motion;
    const cycle = cycleOf(walk.phase, 1);
    // The weight goes over the planted foot, and the hips turn with the leg in front.
    const over = Math.cos((cycle - gait.planted / 2) * Math.PI * 2) * 0.1 * gait.gather;
    const turn = -0.1 * this.strideSwing();
    const { air } = flight;
    const height = legs.pelvis + breath * 0.025 - squat * 0.42 + flight.rise * air + seat.up;
    nodes.pelvis.position.set(
      over + flight.driftX * air,
      height - gait.sink + bobAt(gait, cycle),
      flight.driftZ * air,
    );
    // In the air the hips tip with the rest, so the legs hang from hips that lean.
    const hips = HIP_LEAN * air;
    nodes.pelvis.rotation.set(
      squat * 0.05 + motion.leanForward * hips + seat.forward,
      turn - 0.05,
      -motion.leanSide * hips - seat.side,
    );
    const sway = still ? 0 : Math.sin(time * 0.42) * 0.025;
    nodes.torso.rotation.set(
      0.03 + breath * 0.008 + squat * 0.1 + motion.leanForward * (1 - hips),
      0.06 + sway + motion.twist - turn,
      -motion.leanSide * (1 - hips),
    );
    const glance = still ? 0 : Math.sin(time * 0.31) * 0.16 + Math.sin(time * 0.83) * 0.05;
    nodes.head.rotation.set(0.04 - breath * 0.01, glance + motion.look, 0);
  }

  private poseArm(side: Side, breath: number): void {
    const arm = this.motion.arms[side];
    const { shoulder, upper, fore, grip, reach } = this.armJoints[side];
    const { aim, guard, swing, kick, carry, droop } = arm;
    const { body } = this.motion;
    const sway = body.arms[side];
    const w = SIDE_SIGN[side];
    // A hanging arm swings against the leg on its own side.
    const march = w * this.strideSwing() * 0.22 * (1 - aim) * (1 - guard);
    shoulder.position.y = this.torso.shoulder[1] + breath * 0.012;
    shoulder.rotation.x = -aim * 0.08;
    upper.rotation.set(
      mix(mix(0.1, -0.34, aim), -0.62, guard) + breath * 0.012 + kick * 0.14 - swing * 1.15 + march,
      -w * guard * 1.25 + w * swing * 0.35,
      w * (mix(this.splay, 0.1, aim) + swing * 0.25),
    );
    fore.rotation.set(
      mix(mix(-0.1 - carry - droop, -1.24 - droop, aim), -0.95, guard) - kick * 0.1 - swing * 0.75,
      0,
      -w * mix(0.05, 0, aim),
    );
    swayArm(sway, w, shoulder, upper, fore, reach.mount, reach.rests);
    const { act } = this.motion;
    if (act) actArm(side, act[`${side}Arm`], this.torso, this.armJoints[side], this.nodes);
    const free = (1 - guard) * (1 - Math.min(1, Math.max(0, Math.abs(swing))));
    grip.rotation.set(
      Math.PI / 2 + droop * (1 - guard),
      0,
      -w * 0.95 * (1 - aim) * free * arm.roll,
    );
    if (aim * free > 0) levelGrip(this.trunk, reach, this.motion.twist, sway, aim * free);
    if (sway.hold > 0 || sway.level > 0) holdGun(this.trunk, reach, sway, body);
  }

  private poseLeg(side: Side): void {
    const { legs, motion } = this;
    const { walk, flight } = motion;
    const x = SIDE_SIGN[side];
    const { thigh, shin, foot } = this.legJoints[side];
    writeStep(step, gait, cycleOf(walk.phase, x));
    // Standing, one foot is ahead of the other. Walking, both step about the middle.
    const ahead = legs.stance[side === 'left' ? 1 : 2] * (1 - gait.gather);
    const act = motion.act?.[`${side}Leg`];
    const pitch = step.pitch * Math.cos(walk.direction) + (act ? toePitch(act) : 0);
    const toeOut = x * (legs.toeOut + (act ? toeTurn(act) : 0));
    ankle.set(
      x * footWidth(legs, gait.gather, walk.direction) + step.along * Math.sin(walk.direction),
      soleRise(legs, pitch) + step.lift,
      ahead + step.along * Math.cos(walk.direction),
    );
    if (act) actFoot(side, act, legs, ankle);
    hip.set(x * legs.hip[0], legs.hip[1], 0).applyMatrix4(this.nodes.pelvis.matrix);
    foot.rotation.set(pitch, toeOut, 0);
    if (flight.air > 0) {
      hangLeg(hanging, hung, legs, hip, side, flight);
      ankle.lerp(hanging, flight.air);
      foot.rotation.x = mix(foot.rotation.x, hung.pitch, flight.air);
      foot.rotation.z = hung.roll * flight.air;
    }
    layLeg(legs, hip, ankle, toeOut, thigh, shin);
    foot.position.copy(ankle);
  }
}

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/**
 * How much farther out an arm has to hang to clear legs drawn for another
 * core: enough to bring the hand to where that core's own arm would have
 * it. Without it a narrow core's forearms go through a wide pair of thighs.
 */
function spread(torso: TorsoSpec, usual: TorsoSpec): number {
  const gap = usual.shoulder[0] - torso.shoulder[0];
  return Math.asin(Math.max(0, gap) / (torso.upperArm + torso.foreArm));
}

/** An empty group hung on `parent`: where a piece or a part will turn. */
function joint(parent: Object3D, x = 0, y = 0, z = 0): Group {
  const group = new Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

/** How high the ankle is when the foot rests on its toes or its heel, pitched by `pitch`. */
function soleRise(legs: LegsSpec, pitch: number): number {
  const toes = (legs.spurred ? 2 : 1.36) * legs.foot[1];
  const heel = legs.foot[1];
  const lever = pitch > 0 ? toes : -heel;
  return legs.ankle * Math.cos(pitch) + lever * Math.sin(pitch);
}
