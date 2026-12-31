import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { ArmSway, BodyMotion, Held } from './bodyMotion';

/**
 * Keeps a gun on its line of fire while the body under it leans, turns and
 * is thrown about: the arm is laid from its shoulder to the grip, as a leg is
 * from its hip to its foot. Where the shoulder has gone too far, the gun
 * slides along its own line, so what is seen of it never leaves its shots.
 */

/** An arm's joints, how long its two bones are, and which side it is on: 1 for the mech's left. */
export interface Reach {
  readonly shoulder: Object3D;
  readonly upper: Object3D;
  readonly fore: Object3D;
  readonly grip: Object3D;
  /** Where a shoulder carries a gun of its own, and where that is as it is built. */
  readonly mount: Object3D;
  readonly rests: Vector3;
  /** From the shoulder to the elbow, and from there to the middle of what it holds. */
  readonly bones: readonly [upper: number, fore: number];
  readonly side: 1 | -1;
}

/** Where a gun stands that is on neither arm, and where that is as it is built. */
export type StandReach = Pick<Reach, 'mount' | 'rests'>;

/** What the shoulder hangs on, from the ground up. */
export interface Hung {
  readonly whole: Object3D;
  readonly pelvis: Object3D;
  readonly torso: Object3D;
}

/** The least and the most of its length an arm is ever laid out to: straight, it would have no way to bend. */
const LEAST = 0.3;
const MOST = 0.97;
/**
 * How far out it holds a gun that would else be nearer, as a share of its
 * length, and how far at most it holds one out for that, in model units. Any
 * nearer, and the hand is in the chest and the gun behind it: any further, and
 * its shots would start inside the barrel.
 */
const HELD_OUT = 0.76;
const PUSHED = 2;
/** How far under the shoulder a gun is held, in model units. */
const DROP = 0.75;
/** How far a gun on a shoulder slides over toward its line, in model units. */
const RAIL = 1;
/** Which way an elbow points, out from the body, up and ahead. */
const ELBOW = { out: 0.62, up: -0.72, ahead: -0.3 } as const;

// Reused by every pose. See `Skeleton`.
const UP = new Vector3(0, 1, 0);
const ACROSS = new Vector3(1, 0, 0);
const chain = new Quaternion();
const turned = new Quaternion();
const gun = new Quaternion();
const own = new Quaternion();
const goal = new Quaternion();
const upperTurn = new Quaternion();
const foreTurn = new Quaternion();
const carried = new Matrix4();
const back = new Matrix4();
const basis = new Matrix4();
const from = new Vector3();
const hand = new Vector3();
const line = new Vector3();
const lift = new Vector3();
const stood = new Vector3();
const gap = new Vector3();
const along = new Vector3();
const pole = new Vector3();
const elbow = new Vector3();
const xAxis = new Vector3();
const yAxis = new Vector3();
const zAxis = new Vector3();

/**
 * Turns a weapon in the hand until it is level and points where the torso's
 * `twist` does, `share` of the way, but for what the body's own motion turns
 * and dips it by. The arm alone comes within a few degrees, which would show
 * against the bullets it fires.
 */
export function levelGrip(
  { whole, pelvis, torso }: Hung,
  { shoulder, upper, fore, grip }: Reach,
  twist: number,
  { turn, dip }: ArmSway,
  share: number,
): void {
  chain.copy(whole.quaternion).multiply(pelvis.quaternion).multiply(torso.quaternion);
  chain.multiply(shoulder.quaternion).multiply(upper.quaternion).multiply(fore.quaternion);
  goal.setFromAxisAngle(UP, twist + turn);
  if (dip !== 0) goal.multiply(turned.setFromAxisAngle(ACROSS, dip));
  grip.quaternion.slerp(goal.premultiply(chain.invert()), Math.min(1, share));
}

/** Lays the arm to its gun, or levels the gun its shoulder carries, by as much as `sway` says. Call it once the trunk and the arm are posed. */
export function holdGun(hung: Hung, reach: Reach, sway: ArmSway, body: BodyMotion): void {
  const { whole, pelvis, torso } = hung;
  const { shoulder, upper, fore, grip, mount, side } = reach;
  const share = Math.min(1, sway.hold);
  whole.updateMatrix();
  pelvis.updateMatrix();
  torso.updateMatrix();
  shoulder.updateMatrix();
  // Everything from here on is in the directions of the whole body, which may be tipped and narrowed.
  carried.copy(pelvis.matrix).multiply(torso.matrix).multiply(shoulder.matrix);
  from.setFromMatrixPosition(carried);
  chain.copy(pelvis.quaternion).multiply(torso.quaternion).multiply(shoulder.quaternion);
  line.set(Math.sin(sway.yaw), 0, Math.cos(sway.yaw));
  back.copy(whole.matrix).invert();

  // On the ground's own directions first: how high the shoulder is there says how high the gun is held.
  stood.copy(from).applyMatrix4(whole.matrix);
  const rise = stood.y - DROP - sway.y;
  hand.set(sway.x + body.seenX * rise, sway.y + rise, sway.z + body.seenZ * rise);
  const [upperBone, foreBone] = reach.bones;
  const most = (upperBone + foreBone) * MOST;
  lift.set(body.seenX, 1, body.seenZ);
  liftInReach(stood, hand, line, lift, most);
  const bones = upperBone + foreBone;
  slideInReach(stood, hand, line, bones * LEAST, bones * HELD_OUT, sway.back, most);

  hand.applyMatrix4(back);
  layAlong(sway);
  mount.quaternion.identity();
  turnMount(mount, sway);
  if (share <= 0) {
    toLine(mount, sway, body, whole);
    return;
  }

  along.copy(hand).sub(from);
  const far = Math.min(along.length(), most);
  along.normalize();
  pole.set(side * ELBOW.out, ELBOW.up, ELBOW.ahead).applyQuaternion(chain);
  pole.addScaledVector(along, -pole.dot(along)).normalize();
  const down = (upperBone ** 2 + far * far - foreBone ** 2) / (2 * far);
  const out = Math.sqrt(Math.max(0, upperBone ** 2 - down * down));
  elbow.copy(from).addScaledVector(along, down).addScaledVector(pole, out);
  hand.copy(from).addScaledVector(along, far);
  // Both bones bend about the same line, square to the plane they lie in.
  xAxis.copy(along).cross(pole).normalize();
  layBone(upperTurn, from, elbow);
  layBone(foreTurn, elbow, hand);

  // Where the arm alone would point it: what is left of that once it is held stays as it was, however the arm is laid.
  own.copy(chain).multiply(upper.quaternion).multiply(fore.quaternion).multiply(grip.quaternion);
  goal.copy(chain).invert().multiply(upperTurn);
  upper.quaternion.slerp(goal, share);
  goal.copy(upperTurn).invert().multiply(foreTurn);
  fore.quaternion.slerp(goal, share);
  turned.copy(chain).multiply(upper.quaternion).multiply(fore.quaternion).invert();
  grip.quaternion.copy(turned).multiply(own.slerp(gun, share));
}

/** Levels a gun that stands where the head would be, or over the back, by as much as `held` says. Call it once the trunk is posed, and the stand itself. */
export function holdStand(hung: Hung, { mount, rests }: StandReach, held: Held, body: BodyMotion) {
  mount.position.copy(rests);
  if (held.level <= 0) return;
  const { whole, pelvis, torso } = hung;
  for (const node of [whole, pelvis, torso]) node.updateMatrix();
  carried.copy(pelvis.matrix).multiply(torso.matrix);
  chain.copy(pelvis.quaternion).multiply(torso.quaternion);
  back.copy(whole.matrix).invert();
  layAlong(held);
  turnMount(mount, held);
  toLine(mount, held, body, whole);
}

/**
 * Raises or lowers a line that passes too far from the shoulder, along the
 * way it is looked at from: what is seen of it stays where it was.
 */
function liftInReach(
  shoulder: Vector3,
  hand: Vector3,
  line: Vector3,
  seen: Vector3,
  most: number,
): void {
  gap.copy(hand).sub(shoulder);
  gap.addScaledVector(line, -gap.dot(line));
  pole.copy(seen).addScaledVector(line, -seen.dot(line));
  // How far `by` it has to go: |gap + by * pole| = most, the nearer of the two.
  const a = pole.lengthSq();
  const b = gap.dot(pole);
  const c = gap.lengthSq() - (most * 0.98) ** 2;
  if (c <= 0 || a < 1e-6) return;
  const root = Math.sqrt(Math.max(0, b * b - a * c));
  const by = b < 0 ? (-b - root) / a : (-b + root) / a;
  hand.addScaledVector(seen, by);
}

/** How far along a line a point is that is `far` away, on a line whose nearest is the root of `aside` away. */
const reaches = (far: number, aside: number): number => Math.sqrt(Math.max(0, far * far - aside));

/**
 * Moves `hand` along `line` until it is `held` from the shoulder, less what a
 * shot has pushed it `back`, as far as it may be pushed for that, or further
 * out if its shots leave there: but never nearer than `least`, nor farther
 * than `most` if it can be.
 */
function slideInReach(
  shoulder: Vector3,
  hand: Vector3,
  line: Vector3,
  least: number,
  held: number,
  back: number,
  most: number,
): void {
  gap.copy(hand).sub(shoulder);
  const ahead = gap.dot(line);
  const aside = gap.lengthSq() - ahead * ahead;
  const out = Math.max(ahead, Math.min(ahead + PUSHED, reaches(held, aside) - back));
  const to = Math.max(reaches(least, aside), Math.min(reaches(most, aside), out));
  hand.addScaledVector(line, to - ahead);
}

/** Moves a gun on its shoulder toward its line, as far as its rail lets it. */
function toLine(mount: Object3D, sway: Held, body: BodyMotion, whole: Object3D): void {
  carried.premultiply(whole.matrix);
  stood.copy(mount.position).applyMatrix4(carried);
  gap.set(sway.x, sway.y, sway.z).sub(stood);
  // Only what is seen of the way there counts: square to the line, and to the way it is looked at.
  pole.set(Math.sin(sway.yaw), 0, Math.cos(sway.yaw)).cross(lift.set(body.seenX, 1, body.seenZ));
  const off = gap.dot(pole) / pole.lengthSq();
  gap.copy(pole).multiplyScalar(off);
  gap.clampLength(0, RAIL).multiplyScalar(Math.min(1, sway.level));
  mount.position.copy(stood.add(gap).applyMatrix4(back.copy(carried).invert()));
}

/** Sets `gun` to the turn of one that lies level along its line, in the directions of the whole body. `back` is the way from the ground's to those. */
function layAlong({ yaw }: Held): void {
  line.set(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(back);
  lift.set(0, 1, 0).transformDirection(back);
  facing(gun, line, lift);
}

/** Turns what carries a gun, itself hung on `chain`, toward where the gun lies as `gun` does, as far as it is to be levelled. */
function turnMount(mount: Object3D, { rest, level }: Held): void {
  goal.copy(chain).invert().multiply(gun).multiply(turned.setFromAxisAngle(ACROSS, rest));
  mount.quaternion.slerp(goal, Math.min(1, level));
}

/** Hangs a bone from `top` to `end`, bent about `xAxis`. */
function layBone(turn: Quaternion, top: Vector3, end: Vector3): void {
  yAxis.copy(top).sub(end).normalize();
  zAxis.copy(xAxis).cross(yAxis);
  turn.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
}

/** Faces +z along `ahead`, with +y as near to `up` as that leaves. */
function facing(turn: Quaternion, ahead: Vector3, up: Vector3): void {
  zAxis.copy(ahead);
  xAxis.copy(up).cross(zAxis).normalize();
  yAxis.copy(zAxis).cross(xAxis);
  turn.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
}
