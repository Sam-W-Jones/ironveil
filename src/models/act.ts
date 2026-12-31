import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { handScale, type LegsSpec, type TorsoSpec } from './frame';
import { SIDE_SIGN, SIDES, type Side } from './motion';

/**
 * How a body holds itself in a scripted scene: a kneel, a fall, a fist on
 * the floor. It is added to how the body walks, stands and aims, so an act
 * of nothing but its defaults leaves it as it is in a fight. Turns are in
 * degrees. Feet and hips go by shares of the legs' own length, so that one
 * pose suits a light frame and a heavy one.
 */
export interface Act {
  /** The pelvis: lowered by a share of its height, moved in model units, and turned. */
  readonly hips: {
    down: number;
    ahead: number;
    side: number;
    nod: number;
    tip: number;
    turn: number;
  };
  readonly chest: { nod: number; tip: number; turn: number };
  readonly head: { nod: number; tip: number; turn: number };
  readonly leftArm: ArmAct;
  readonly rightArm: ArmAct;
  readonly leftLeg: LegAct;
  readonly rightLeg: LegAct;
  readonly base: BaseAct;
}

export interface ArmAct {
  /** How far a weapon in the hand is raised and pointed: 1, as in a fight, unless given. */
  aim: number;
  /** Swings the arm forward, away from the body, and about itself; and bends the elbow. */
  raise: number;
  out: number;
  turn: number;
  bend: number;
  /** 0 to 1: how far the hand has gone to a spot of its own... */
  plant: number;
  /** ...which is this far to its own side, up and ahead of the mech's middle, in model units. */
  spotOut: number;
  spotUp: number;
  spotAhead: number;
}

export interface LegAct {
  /** Moves the foot, by shares of the leg's length. */
  ahead: number;
  out: number;
  up: number;
  /** Raises the heel, or below 0 the toes. */
  toe: number;
  /** Turns the toes and the knee out, away from the body. */
  turn: number;
}

/** What it stands on, for one on more than two legs or on tracks, and the whole of it with that. */
export interface BaseAct {
  /** How much farther out than usual its feet are planted, as a share of that. */
  spread: number;
  /** 0 to 1: how far they have stepped back in, one set after the other. */
  gather: number;
  /** Tips all of it back on its heels, nose up, and raises it by so many model units. */
  nose: number;
  up: number;
}

export type ActPart = keyof Act;

const arm = (): ArmAct => ({
  ...{ aim: 1, raise: 0, out: 0, turn: 0, bend: 0 },
  ...{ plant: 0, spotOut: 2.4, spotUp: 0.5, spotAhead: 2.4 },
});
const leg = (): LegAct => ({ ahead: 0, out: 0, up: 0, toe: 0, turn: 0 });

/** A body that stands as in a fight. */
export const createAct = (): Act => ({
  hips: { down: 0, ahead: 0, side: 0, nod: 0, tip: 0, turn: 0 },
  chest: { nod: 0, tip: 0, turn: 0 },
  head: { nod: 0, tip: 0, turn: 0 },
  leftArm: arm(),
  rightArm: arm(),
  leftLeg: leg(),
  rightLeg: leg(),
  base: { spread: 0, gather: 0, nose: 0, up: 0 },
});

export const ACT_PARTS = Object.keys(createAct()) as ActPart[];

const RAD = Math.PI / 180;

/** Turns the hips, the chest and the head from where the walk and the aim have put them. */
export function actTrunk(
  act: Act,
  legs: LegsSpec,
  arms: TorsoSpec,
  nodes: Readonly<Record<'pelvis' | 'torso' | 'head', Object3D>>,
): void {
  const { hips, chest, head } = act;
  const { pelvis, torso } = nodes;
  pelvis.position.x += hips.side;
  pelvis.position.y -= hips.down * legs.pelvis;
  pelvis.position.z += hips.ahead;
  pelvis.rotation.x += hips.nod * RAD;
  pelvis.rotation.y += hips.turn * RAD;
  pelvis.rotation.z -= hips.tip * RAD;
  torso.rotation.x += chest.nod * RAD;
  torso.rotation.y += chest.turn * RAD;
  torso.rotation.z -= chest.tip * RAD;
  nodes.head.rotation.x += head.nod * RAD;
  nodes.head.rotation.y += head.turn * RAD;
  nodes.head.rotation.z -= head.tip * RAD;
  lean(act, arms, nodes);
}

/** How much higher than a middling one the middle of this body's fist is when it rests on the floor: a pose is made for that. */
const fistHigh = (torso: TorsoSpec): number => (handScale(torso) - 1.1) * 0.45;

/** How far the chest may lean after a planted hand, in turns of so many degrees. */
const LEAN = { turns: 24, nod: 1.7, tip: 0.5 };

/**
 * Leans the chest until the shoulder is near enough for a planted hand to
 * reach its spot. A pose cannot know that: it depends on the core, the legs
 * and the length of the arms.
 */
function lean(
  act: Act,
  torso: TorsoSpec,
  { pelvis, torso: chest }: Readonly<Record<'pelvis' | 'torso', Object3D>>,
): void {
  const longest = torso.upperArm + torso.foreArm + FIST - 0.04;
  for (const side of SIDES) {
    const { plant, spotOut, spotUp, spotAhead } = act[`${side}Arm`];
    if (plant <= 0) continue;
    const w = SIDE_SIGN[side];
    pelvis.updateMatrix();
    for (let i = 0; i < LEAN.turns; i++) {
      chest.updateMatrix();
      into.copy(pelvis.matrix).multiply(chest.matrix);
      elbow.set(w * torso.shoulder[0], torso.shoulder[1], 0).applyMatrix4(into);
      spot.set(w * spotOut, spotUp + fistHigh(torso), spotAhead);
      if (elbow.distanceTo(spot) <= longest) break;
      chest.rotation.x += LEAN.nod * RAD * plant;
      chest.rotation.z -= w * LEAN.tip * RAD * plant;
    }
  }
}

/** Moves a foot from where the walk has it. */
export function actFoot(side: Side, { ahead, out, up }: LegAct, legs: LegsSpec, ankle: Vector3) {
  const length = legs.thigh + legs.shin;
  ankle.x += SIDE_SIGN[side] * out * length;
  ankle.y += up * length;
  ankle.z += ahead * length;
}

export const toePitch = ({ toe }: LegAct): number => toe * RAD;
export const toeTurn = ({ turn }: LegAct): number => turn * RAD;

/** The joints of one arm that turn, from the shoulder down. */
export interface ArmJoints {
  readonly shoulder: Object3D;
  readonly upper: Object3D;
  readonly fore: Object3D;
}

/** Swings an arm from where the aim has it, and then the hand to its spot, if it has one. */
export function actArm(
  side: Side,
  act: ArmAct,
  torso: TorsoSpec,
  { shoulder, upper, fore }: ArmJoints,
  { pelvis, torso: chest }: Readonly<Record<'pelvis' | 'torso', Object3D>>,
): void {
  const w = SIDE_SIGN[side];
  upper.rotation.x -= act.raise * RAD;
  upper.rotation.y += w * act.turn * RAD;
  upper.rotation.z += w * act.out * RAD;
  fore.rotation.x -= act.bend * RAD;
  if (act.plant <= 0) return;
  // The spot is given from the ground under the mech, and an arm turns on its shoulder.
  for (const node of [pelvis, chest, shoulder]) node.updateMatrix();
  into.copy(pelvis.matrix).multiply(chest.matrix).multiply(shoulder.matrix).invert();
  spot.set(w * act.spotOut, act.spotUp + fistHigh(torso), act.spotAhead).applyMatrix4(into);
  reach(spot, w, torso, Math.min(1, act.plant), upper, fore);
}

const into = new Matrix4();
const spot = new Vector3();
const way = new Vector3();
const pole = new Vector3();
const elbow = new Vector3();
const xAxis = new Vector3();
const yAxis = new Vector3();
const zAxis = new Vector3();
const basis = new Matrix4();
const wanted = new Quaternion();
const lower = new Quaternion();

/** The way a bone points that hangs. */
const HANGS = new Vector3(0, -1, 0);

/** How far the middle of a fist is past the wrist. */
const FIST = 0.45;

/** Bends an arm so that its fist comes to `to`, from its shoulder: `share` of the way from how it hangs. */
function reach(
  to: Vector3,
  w: number,
  torso: TorsoSpec,
  share: number,
  upper: Object3D,
  fore: Object3D,
): void {
  const a = torso.upperArm;
  const b = torso.foreArm + FIST;
  const far = Math.min(to.length(), a + b - 0.02);
  way.copy(to).normalize();
  // The elbow goes out and back, as a person's does over a planted fist.
  pole.set(w * 0.75, 0.15, -0.65);
  pole.addScaledVector(way, -pole.dot(way)).normalize();
  const along = (a * a + far * far - b * b) / (2 * far);
  elbow.copy(way).multiplyScalar(along);
  elbow.addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
  boneTurn(wanted, elbow);
  upper.quaternion.slerp(wanted, share);
  lower.copy(wanted).invert();
  way.multiplyScalar(far).sub(elbow).applyQuaternion(lower).normalize();
  // It only bends at the elbow, and never turns about itself there, however far it bends.
  wanted.setFromUnitVectors(HANGS, way);
  fore.quaternion.slerp(wanted, share);
}

/** The turn that points a hanging bone along `to`, with its front as far forward as that leaves it. */
function boneTurn(out: Quaternion, to: Vector3): void {
  yAxis.copy(to).normalize().negate();
  zAxis.set(0, 0, 1);
  // One that points straight ahead has its front up.
  if (Math.abs(yAxis.z) > 0.98) zAxis.set(0, 1, 0);
  zAxis.addScaledVector(yAxis, -zAxis.dot(yAxis)).normalize();
  xAxis.crossVectors(yAxis, zAxis);
  out.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
}
