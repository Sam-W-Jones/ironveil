import { Quaternion, Vector3, type Object3D } from 'three';
import type { Mech } from '../../models/mech';
import { SIDE_SIGN, SIDES } from '../../models/motion';
import { placeOutlet, type Part } from '../../models/part';
import type { BodyPiece } from '../../models/skeleton';
import type { StagedBody } from '../staging';
import { farTip, lowestTip } from './tips';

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
export const FOOT = 0.9;
/** Turned less than this, in radians, a mech begins to stand on its feet again. */
const UPRIGHT = 0.5;
/** How far a part on the body may be pressed into the floor by one that lies on it, in model units. */
const PRESSED = 1;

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
  // Whatever else is on it may be pressed into the floor a little, and no further.
  for (const part of [...fast, parts.back, parts.head]) {
    if (part && lowestTip(part, at)) lowest = Math.min(lowest, at.y + PRESSED * unit);
  }
  const sole = (mech.under?.tracks ? 0 : FOOT) * unit;
  for (const foot of feet) lowest = Math.min(lowest, foot.getWorldPosition(at).y - sole);
  // The nearer it is to standing, the more its feet decide.
  middle.set(0, 1, 0).applyEuler(rotation);
  position.y += (up - lowest) * Math.min(1, Math.acos(Math.min(1, middle.y)) / UPRIGHT);
}

/** How far over the floor the end of a weapon is kept, in model units. */
const CLEAR = 0.35;
/** How far any other point of it may be in the floor. */
const SUNK = 0.3;
/** How often it is tipped again, as another point of it is the lowest by then. */
const TRIES = 3;
/** How much more it is tipped ahead of the mech than the way that it leans, as a share of its length, */
const AHEAD = 0.8;
/** and how far into the floor it is before that counts in full. */
const DEEP = 0.2;
/** Where a weapon in a planted fist points: out to that side, up, and ahead. The knuckles are on the floor, and so it lies clear of them. */
const ASIDE = [0.86, 0.36, 0.36] as const;

const grip = new Vector3();
const end = new Vector3();
const to = new Vector3();
const ahead = new Vector3();
const axis = new Vector3();
const turn = new Quaternion();
const frame = new Quaternion();

/**
 * Turns a weapon in a planted fist aside, and tips one in a hanging hand up,
 * until its end is clear of the floor. A pose is made for a hand, and a lance
 * is as long as an arm. A blade or a plate is broad too, and goes up until no
 * corner of it is deep in the floor: but for its stock, which would only bring
 * the end down again.
 */
export function liftGuns(mech: Mech, unit: number): void {
  const { quaternion } = mech.rig.root;
  // One that is upside down has nothing ahead of it.
  const upright = Math.max(0, ahead.set(0, 1, 0).applyQuaternion(quaternion).y);
  ahead.set(0, 0, upright).applyQuaternion(quaternion);
  for (const side of SIDES) {
    const part = mech.parts[side];
    if (!part || !mech.holds(side)) continue;
    const mount = mech.rig.mounts[`${side}Grip`];
    mount.getWorldPosition(grip);
    const planted = mech.rig.motion.act?.[`${side}Arm`].plant ?? 0;
    if (planted > 0) layAside(part, mount, SIDE_SIGN[side], planted, quaternion);
    endOf(part);
    if (end.y < CLEAR * unit) tipEnd(mount, CLEAR * unit);
    for (let i = 0; i < TRIES; i++) {
      endOf(part);
      end.sub(grip).setY(0).normalize();
      if (!lowestTip(part, at, { from: grip, way: end }) || at.y >= -SUNK * unit) break;
      tipCorner(mount, -SUNK * unit);
    }
  }
}

/** Where a weapon ends, into `end`: at its muzzle, or as far from the hand as it goes. */
function endOf(part: Part): void {
  const [muzzle] = part.muzzles;
  if (muzzle) placeOutlet(muzzle, end, way);
  else farTip(part, end);
}

/** A hand that is let go of goes slowly, then fast, then slowly. What is in it has the farthest to turn, and does so at one pace. */
const evenly = (share: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, share)) / 3);

/** Turns what is in a fist out to its side, by how far that is planted: a gun by the line of its barrel, anything else by where it ends. */
function layAside(
  part: Part,
  mount: Object3D,
  side: number,
  share: number,
  body: Quaternion,
): void {
  endOf(part);
  if (part.muzzles.length === 0) way.copy(end).sub(grip);
  const [out, up, on] = ASIDE;
  to.set(side * out, up, on).applyQuaternion(body);
  turn.setFromUnitVectors(way.normalize(), to.normalize());
  turnMount(mount, turn.slerp(frame.identity(), 1 - evenly(share)));
  mount.updateMatrixWorld(true);
}

/** Turns what hangs on a mount until its end is as high as `floor`. */
function tipEnd(mount: Object3D, floor: number): void {
  end.sub(grip);
  const long = end.length();
  // It goes up the way that it leans. One that hangs straight down leans another way in each frame.
  const deep = Math.min(1, (floor - grip.y - end.y) / (long * DEEP));
  const lean = AHEAD * long * deep;
  to.set(end.x + ahead.x * lean, 0, end.z + ahead.z * lean);
  if (to.lengthSq() < 1e-9) return;
  const level = Math.max(-1, Math.min(1, (floor - grip.y) / long));
  to.setLength(Math.sqrt(1 - level * level)).setY(level);
  turnMount(mount, turn.setFromUnitVectors(end.divideScalar(long), to));
}

/** Turns it up further the same way, until the corner of it that is at `at` is as high as `floor`. */
function tipCorner(mount: Object3D, floor: number): void {
  at.sub(grip);
  const out = at.x * end.x + at.z * end.z;
  const level = Math.max(-1, Math.min(1, (floor - grip.y) / Math.hypot(out, at.y)));
  axis.set(-end.z, 0, end.x);
  turnMount(mount, turn.setFromAxisAngle(axis, Math.asin(level) - Math.atan2(at.y, out)));
}

/** Turns a mount as the world has it, though it hangs from a hand. */
function turnMount(mount: Object3D, by: Quaternion): void {
  mount.parent?.getWorldQuaternion(frame);
  by.multiply(frame).premultiply(frame.invert());
  mount.quaternion.premultiply(by);
}
