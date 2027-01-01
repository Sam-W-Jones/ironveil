import { Group, Vector3 } from 'three';
import { actArm, actFoot, actTrunk, toePitch, toeTurn } from './act';
import { bendTrunk, swayArm } from './bodyPose';
import { FRAMES, type BodyChoice, type LegsSpec, type TorsoSpec } from './frame';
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
import { holdGun, holdStand, levelGrip } from './gunReach';
import { hangJoints, spread, type BodyPiece, type Joints, type Mount } from './joints';
import { layLeg } from './limb';
import {
  createMotion,
  REST_CARRY,
  SIDE_SIGN,
  SIDES,
  STANDS,
  type Motion,
  type Side,
} from './motion';

export { BODY_PIECES, MOUNTS, type BodyPiece, type Mount } from './joints';

/** How much of a flying mech's lean is in its hips: the rest is at its waist, which is all of it on the ground. */
const HIP_LEAN = 0.6;

// Reused by every pose: ten mechs are posed each frame, and none may leave garbage behind.
const hip = new Vector3();
/** A corner of what is under a foot, from its ankle. */
export type Corner = readonly [up: number, ahead: number];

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
  /** What its feet stand on, if they have more under them than their own soles. */
  soles: readonly Corner[] = [];
  /** What the body is doing. Change it, then call `pose`. */
  readonly motion: Motion = createMotion();
  private readonly torso: TorsoSpec;
  private readonly legs: LegsSpec;
  /** How far the arms hang out from this body, in radians: farther over wider legs than the core's own. */
  private readonly splay: number;
  private readonly joints: Joints;
  /** How far its head has turned by itself, as it looks about at rest. A gun does not. */
  private glance = 0;

  constructor(choice: BodyChoice) {
    const torso = (this.torso = FRAMES[choice.core].torso);
    this.legs = FRAMES[choice.legs].legs;
    this.splay = torso.splay + spread(torso, FRAMES[choice.legs].torso);
    this.joints = hangJoints(this.root, choice);
    this.nodes = this.joints.nodes;
    this.mounts = this.joints.mounts;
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
    bendTrunk(this.joints.trunk, motion.body, motion.twist);
    for (const side of SIDES) this.poseArm(side, breath);
    this.poseStands();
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
    this.glance = still ? 0 : Math.sin(time * 0.31) * 0.16 + Math.sin(time * 0.83) * 0.05;
    nodes.head.rotation.set(0.04 - breath * 0.01, this.glance + motion.look, 0);
  }

  private poseArm(side: Side, breath: number): void {
    const arm = this.motion.arms[side];
    const { act, body } = this.motion;
    const { shoulder, upper, fore, grip, reach } = this.joints.arms[side];
    const { guard, swing, kick, carry, droop } = arm;
    // A scene has the last word on how far a weapon is raised, or a hand that wide legs hold up.
    const aim = Math.max(arm.aim, arm.rest * (act?.[`${side}Arm`].aim ?? 1));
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
    if (act) actArm(side, act[`${side}Arm`], this.torso, this.joints.arms[side], this.nodes);
    const free = (1 - guard) * (1 - Math.min(1, Math.max(0, Math.abs(swing))));
    grip.rotation.set(
      Math.PI / 2 + droop * (1 - guard),
      0,
      -w * 0.95 * (1 - aim) * free * arm.roll,
    );
    const { trunk } = this.joints;
    if (aim * free > 0) levelGrip(trunk, reach, this.motion.twist, sway, aim * free);
    if (sway.hold > 0 || sway.level > 0) holdGun(trunk, reach, sway, body);
  }

  /** A gun where the head would be looks where a head would, and one over the back hangs as what is on it does, until they are held on their lines. */
  private poseStands(): void {
    const { trunk, stands } = this.joints;
    const { body } = this.motion;
    const { neck } = this.mounts;
    neck.rotation.copy(trunk.head.rotation);
    neck.rotation.y -= this.glance;
    for (const stand of STANDS) holdStand(trunk, stands[stand], body.stands[stand], body);
  }

  private poseLeg(side: Side): void {
    const { legs, motion } = this;
    const { walk, flight } = motion;
    const x = SIDE_SIGN[side];
    const { thigh, shin, foot } = this.joints.legs[side];
    writeStep(step, gait, cycleOf(walk.phase, x));
    // Standing, one foot is ahead of the other. Walking, both step about the middle.
    const ahead = legs.stance[side === 'left' ? 1 : 2] * (1 - gait.gather);
    const act = motion.act?.[`${side}Leg`];
    const pitch = step.pitch * Math.cos(walk.direction) + (act ? toePitch(act) : 0);
    const toeOut = x * (legs.toeOut + (act ? toeTurn(act) : 0));
    ankle.set(
      x * footWidth(legs, gait.gather, walk.direction) + step.along * Math.sin(walk.direction),
      soleRise(legs, pitch, this.soles) + step.lift,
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

/** How high the ankle is when the foot rests on its toes or its heel, or on the lowest corner of what is under it, pitched by `pitch`. */
function soleRise(legs: LegsSpec, pitch: number, under: readonly Corner[]): number {
  const toes = (legs.spurred ? 2 : 1.36) * legs.foot[1];
  const heel = legs.foot[1];
  const lever = pitch > 0 ? toes : -heel;
  let rise = legs.ankle * Math.cos(pitch) + lever * Math.sin(pitch);
  for (const [up, ahead] of under)
    rise = Math.max(rise, ahead * Math.sin(pitch) - up * Math.cos(pitch));
  return rise;
}
