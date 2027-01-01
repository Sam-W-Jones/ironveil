import { Quaternion, Vector3, type Object3D } from 'three';
import type { Mech } from '../../models/mech';
import { SIDE_SIGN, SIDES } from '../../models/motion';
import { placeOutlet } from '../../models/part';
import type { BodyPiece } from '../../models/skeleton';
import { SHADOW, type FightMarks } from '../fightMarks';
import { roomYOf, type Space } from '../space';
import type { StagedBody } from '../staging';

/** How high the middle of a mech is, in model units: it turns over about that. */
const MIDDLE = 5.4;

/** How far each joint is from the outside of what it carries, in model units: enough to tell what a rolling mech lies on. */
const BULK: readonly (readonly [piece: BodyPiece, radius: number])[] = [
  ['leftShin', 0.7],
  ['rightShin', 0.7],
  ['leftHand', 0.75],
  ['rightHand', 0.75],
  ['leftForeArm', 0.6],
  ['rightForeArm', 0.6],
  ['leftPauldron', 1.5],
  ['rightPauldron', 1.5],
  ['pelvis', 1],
  ['torso', 1.3],
  ['head', 1.1],
];
/** How far an ankle is over its sole. A track is known by where it meets the floor. */
const FOOT = 0.9;
/** Turned less than this, in radians, a mech begins to stand on its feet again. */
const UPRIGHT = 0.5;

const middle = new Vector3();
const at = new Vector3();
const way = new Vector3();

/**
 * Raises a mech off the floor, and turns it over about its middle. One that
 * is turned over is as high as whatever is lowest of it: a pose cannot know
 * which part of which body that will be.
 */
export function turnOver(mech: Mech, { up, pitch, roll }: StagedBody, unit: number): void {
  const { rig, feet, parts } = mech;
  const { position, rotation } = rig.root;
  position.y += up;
  if (pitch === 0 && roll === 0) return;
  rotation.order = 'YXZ';
  rotation.x = pitch;
  rotation.z = -roll;
  middle.set(0, -MIDDLE * unit, 0).applyEuler(rotation);
  position.add(middle);
  position.y += MIDDLE * unit;
  rig.root.updateMatrixWorld(true);
  let lowest = Infinity;
  for (const [piece, radius] of BULK) {
    lowest = Math.min(lowest, rig.nodes[piece].getWorldPosition(at).y - radius * unit);
  }
  for (const side of SIDES) {
    // A gun in a hand is tipped clear of the floor instead, so that the mech does not stand on it: see liftGuns.
    if (mech.holds(side)) continue;
    for (const muzzle of parts[side]?.muzzles ?? []) {
      placeOutlet(muzzle, at, way);
      lowest = Math.min(lowest, at.y);
    }
  }
  const sole = (mech.under?.tracks ? 0 : FOOT) * unit;
  for (const foot of feet) lowest = Math.min(lowest, foot.getWorldPosition(at).y - sole);
  // The nearer it is to standing, the more its feet decide.
  middle.set(0, 1, 0).applyEuler(rotation);
  position.y += (up - lowest) * Math.min(1, Math.acos(Math.min(1, middle.y)) / UPRIGHT);
}

/** How far over the floor the end of a gun is kept, in model units. */
const CLEAR = 0.35;
/** Where a gun in a planted fist points: out to that side, up, and ahead. The knuckles are on the floor, and so it lies clear of them. */
const ASIDE = [0.86, 0.36, 0.36] as const;

const grip = new Vector3();
const axis = new Vector3();
const turn = new Quaternion();
const frame = new Quaternion();

/**
 * Turns a gun in a planted fist aside, and tips one in a hanging hand up,
 * until its end is clear of the floor. A pose is made for a hand, and a lance
 * is as long as an arm.
 */
export function liftGuns(mech: Mech, unit: number): void {
  for (const side of SIDES) {
    const muzzle = mech.parts[side]?.muzzles[0];
    if (!muzzle || !mech.holds(side)) continue;
    const mount = mech.rig.mounts[`${side}Grip`];
    placeOutlet(muzzle, at, way);
    const planted = mech.rig.motion.act?.[`${side}Arm`].plant ?? 0;
    if (planted > 0) {
      const [out, up, ahead] = ASIDE;
      axis.set(SIDE_SIGN[side] * out, up, ahead).applyQuaternion(mech.rig.root.quaternion);
      turn.setFromUnitVectors(way.normalize(), axis.normalize());
      turnMount(mount, turn.slerp(frame.identity(), 1 - planted));
      mount.updateMatrixWorld(true);
      placeOutlet(muzzle, at, way);
    }
    if (at.y >= CLEAR * unit) continue;
    mount.getWorldPosition(grip);
    at.sub(grip);
    const long = at.length();
    const level = Math.max(-1, Math.min(1, (CLEAR * unit - grip.y) / long));
    const up = Math.asin(level) - Math.asin(Math.max(-1, Math.min(1, at.y / long)));
    axis.set(-at.z, 0, at.x);
    if (up <= 0 || axis.lengthSq() < 1e-9) continue;
    turnMount(mount, turn.setFromAxisAngle(axis.normalize(), up));
  }
}

/** Turns what is in a hand by a turn of the world's: it hangs from the hand, which has its own. */
function turnMount(mount: Object3D, by: Quaternion): void {
  mount.parent?.getWorldQuaternion(frame);
  by.multiply(frame).premultiply(frame.invert());
  mount.quaternion.premultiply(by);
}

/** What a mech may rest on the floor besides its feet: the joint, and how high that is when it does, in model units. */
const HANDS: readonly (readonly [piece: BodyPiece, high: number])[] = [
  ['leftHand', 0.9],
  ['rightHand', 0.9],
];
const KNEES: typeof HANDS = [
  ['leftShin', 1.1],
  ['rightShin', 1.1],
];
/** How wide the shade under such a place is, how dark, and how far over the floor it still has one, in model units. */
const TOUCH = { wide: 1.7, dark: 0.85, over: 1.5 };

/** Every place a mech may touch the floor with, on the stage, `high` over it by so much that it does. */
function eachTouch(mech: Mech, unit: number, visit: (high: number) => void): void {
  const { nodes } = mech.rig;
  for (const [piece, high] of mech.under ? HANDS : [...HANDS, ...KNEES]) {
    nodes[piece].getWorldPosition(at);
    visit(at.y / unit - high);
  }
  for (const foot of mech.feet) {
    foot.getWorldPosition(at);
    visit(at.y / unit - FOOT);
  }
}

/**
 * A close dark shade wherever a mech touches the floor, or nearly does. A
 * camera low down sees past the wide one under the middle of it, and without
 * these its fists and its feet would seem to float.
 */
export function shadeTouches(mech: Mech, marks: FightMarks, space: Space, unit: number): void {
  eachTouch(mech, unit, (high) => {
    const over = Math.max(0, high) / TOUCH.over;
    if (over >= 1) return;
    marks.onFloor(at.x, roomYOf(space, at.z), TOUCH.wide * unit, SHADOW, TOUCH.dark * (1 - over));
  });
}

/** Where a mech touches the floor, or nearly does, on the stage. Of a shin that lies on it, both ends and the middle. */
export function touchesOf(mech: Mech, unit: number): Vector3[] {
  const touches: Vector3[] = [];
  eachTouch(mech, unit, (high) => {
    if (high < TOUCH.over) touches.push(at.clone());
  });
  if (mech.under) return touches;
  for (const [piece] of KNEES) {
    const foot = piece === 'leftShin' ? 'leftFoot' : 'rightFoot';
    mech.rig.nodes[piece].getWorldPosition(at);
    if (at.y / unit > 2) continue;
    touches.push(at.clone().lerp(mech.rig.nodes[foot].getWorldPosition(way), 0.5));
  }
  return touches;
}
