import { Quaternion, Vector3 } from 'three';
import type { Mech } from '../../models/mech';
import { SIDES } from '../../models/motion';
import { placeOutlet } from '../../models/part';
import type { BodyPiece } from '../../models/skeleton';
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
  const { rig, feet, parts, choice } = mech;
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
  // A gun in a hand is tipped clear of the floor instead, so that the mech does not stand on it: see liftGuns.
  const fast = [
    ...SIDES.filter((side) => !mech.holds(side)).map((side) => parts[side]),
    ...[choice.neck && parts.head, choice.rack && parts.back],
  ];
  for (const muzzle of fast.flatMap((part) => (part ? part.muzzles : []))) {
    placeOutlet(muzzle, at, way);
    lowest = Math.min(lowest, at.y);
  }
  const sole = (mech.under?.tracks ? 0 : FOOT) * unit;
  for (const foot of feet) lowest = Math.min(lowest, foot.getWorldPosition(at).y - sole);
  // The nearer it is to standing, the more its feet decide.
  middle.set(0, 1, 0).applyEuler(rotation);
  position.y += (up - lowest) * Math.min(1, Math.acos(Math.min(1, middle.y)) / UPRIGHT);
}

/** How far over the floor the end of a gun is kept, in model units. */
const CLEAR = 0.35;

const grip = new Vector3();
const axis = new Vector3();
const turn = new Quaternion();
const frame = new Quaternion();

/**
 * Tips a gun in a hanging or a planted hand up, until its end is clear of the
 * floor. A pose is made for a hand, and a lance is as long as an arm.
 */
export function liftGuns(mech: Mech, unit: number): void {
  for (const side of SIDES) {
    const muzzle = mech.parts[side]?.muzzles[0];
    if (!muzzle || !mech.holds(side)) continue;
    const mount = mech.rig.mounts[`${side}Grip`];
    placeOutlet(muzzle, at, way);
    if (at.y >= CLEAR * unit) continue;
    mount.getWorldPosition(grip);
    at.sub(grip);
    const long = at.length();
    const level = Math.max(-1, Math.min(1, (CLEAR * unit - grip.y) / long));
    const up = Math.asin(level) - Math.asin(Math.max(-1, Math.min(1, at.y / long)));
    axis.set(-at.z, 0, at.x);
    if (up <= 0 || axis.lengthSq() < 1e-9) continue;
    // The turn is the world's, and the mount hangs from a hand.
    turn.setFromAxisAngle(axis.normalize(), up);
    mount.parent?.getWorldQuaternion(frame);
    turn.multiply(frame).premultiply(frame.invert());
    mount.quaternion.premultiply(turn);
  }
}
