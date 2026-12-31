import { Group, type Object3D } from 'three';
import type { Trunk } from './bodyPose';
import { FRAMES, handScale, type BodyChoice, type TorsoSpec } from './frame';
import type { Reach, StandReach } from './gunReach';
import { SIDE_SIGN, type Side, type Stand } from './motion';

/** The joints of a mech, how they hang on each other, and where its parts are hung. `Skeleton` poses them. */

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

/**
 * Where parts are hung. Put a part's root in one and it moves with the body.
 * `head` is the head's own joint, and turns as it looks about. `neck` is where
 * the head would be, and `rack` is over the back, for an arm in either place:
 * one looks where a head would, and the other goes with the chest.
 */
export const MOUNTS = [
  'back',
  'leftShoulder',
  'rightShoulder',
  'leftGrip',
  'rightGrip',
  'head',
  'neck',
  'rack',
] as const;

export type Mount = (typeof MOUNTS)[number];

/** The parts of a leg and an arm a pose turns. */
export interface Leg {
  readonly thigh: Object3D;
  readonly shin: Object3D;
  readonly foot: Object3D;
}
export interface Arm {
  readonly shoulder: Object3D;
  readonly upper: Object3D;
  readonly fore: Object3D;
  readonly grip: Object3D;
  /** The same arm, as it is laid to a gun that is held where it aims. */
  readonly reach: Reach;
}

/** How far over the neck, and over the back's own mount, the middle of an arm there is. */
const NECK_RISE = 0.7;
const RACK_RISE = 3.3;

/** Every joint of one body. */
export interface Joints {
  readonly nodes: Readonly<Record<BodyPiece, Group>>;
  readonly mounts: Readonly<Record<Mount, Group>>;
  readonly arms: Readonly<Record<Side, Arm>>;
  readonly legs: Readonly<Record<Side, Leg>>;
  readonly stands: Readonly<Record<Stand, StandReach>>;
  /** What all of it but the root is hung on, so that it can be tipped about its waist: see bodyPose.ts. */
  readonly trunk: Trunk;
}

/** Hangs the joints of a body on `root`. */
export function hangJoints(root: Group, choice: BodyChoice): Joints {
  const { torso } = FRAMES[choice.core];
  const { legs } = FRAMES[choice.legs];
  const whole = joint(root);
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
  const nodes = {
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
  const mounts = {
    back: joint(chest, ...torso.back),
    leftShoulder: left.mount,
    rightShoulder: right.mount,
    leftGrip: left.grip,
    rightGrip: right.grip,
    head: joint(nodes.head, 0),
    neck: joint(chest, 0, torso.neck + NECK_RISE, 0.1),
    rack: joint(chest, 0, torso.back[1] + RACK_RISE, torso.back[2]),
  };
  const { neck, rack } = mounts;
  return {
    nodes,
    mounts,
    arms: { left, right },
    legs: { left: leftLeg, right: rightLeg },
    stands: {
      neck: { mount: neck, rests: neck.position.clone() },
      rack: { mount: rack, rests: rack.position.clone() },
    },
    trunk: { whole, pelvis, torso: chest, head: nodes.head, back: mounts.back, rack },
  };
}

/** An empty group hung on `parent`: where a piece or a part will turn. */
function joint(parent: Object3D, x = 0, y = 0, z = 0): Group {
  const group = new Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

/**
 * How much farther out an arm has to hang to clear legs drawn for another
 * core: enough to bring the hand to where that core's own arm would have
 * it. Without it a narrow core's forearms go through a wide pair of thighs.
 */
export function spread(torso: TorsoSpec, usual: TorsoSpec): number {
  const gap = usual.shoulder[0] - torso.shoulder[0];
  return Math.asin(Math.max(0, gap) / (torso.upperArm + torso.foreArm));
}
