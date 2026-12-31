import { Quaternion, Vector3, type Object3D } from 'three';
import type { ArmSway, BodyMotion } from './bodyMotion';
import type { Skin } from './skin';

/**
 * Puts what a body does beyond standing onto its joints: see bodyMotion.ts
 * for what each number is. All of it comes on top of the skeleton's own
 * pose, and at rest none of it changes anything.
 */

/** The joints of a trunk. */
export interface Trunk {
  readonly whole: Object3D;
  readonly pelvis: Object3D;
  readonly torso: Object3D;
  readonly head: Object3D;
  /** Where a back part hangs. */
  readonly back: Object3D;
}

/** How far over the pelvis's own joint the point is that all of it tips about, in model units: its waist, where the hitbox is. */
const WAIST = 0.85;

/** How much of a twist is in the hips, rather than all of it at the waist. */
const HIPS_TURN = 0.3;

/** How much of an arm's swing its shoulder plate goes along with. */
const PLATE = 0.3;

const UP = new Vector3(0, 1, 0);

// Reused by every pose. See `Skeleton`.
const axis = new Vector3();
const waist = new Vector3();
const spun = new Quaternion();

/** Tips, turns and narrows the whole of it, and bends its chest and neck. `twist` is how far the torso is turned on the hips. */
export function bendTrunk(
  { whole, pelvis, torso, head, back }: Trunk,
  body: BodyMotion,
  twist: number,
): void {
  const { tipForward, tipSide, spin, width, height } = body;
  // What it carries goes over with whatever it stands on.
  pelvis.position.y += body.rideHigh;
  pelvis.rotation.x += body.rideForward;
  pelvis.rotation.z -= body.rideSide;
  const lean = Math.hypot(tipForward, tipSide);
  if (lean > 1e-6)
    whole.quaternion.setFromAxisAngle(axis.set(tipForward, 0, -tipSide).divideScalar(lean), lean);
  else whole.quaternion.identity();
  if (spin !== 0) whole.quaternion.multiply(spun.setFromAxisAngle(UP, spin));
  whole.scale.set(width, height, width);
  waist.set(0, pelvis.position.y + WAIST, 0);
  whole.position.set(body.shiftX, body.shiftY, body.shiftZ).add(waist);
  whole.position.sub(waist.multiply(whole.scale).applyQuaternion(whole.quaternion));

  const hips = twist * HIPS_TURN * Math.min(1, lean * 4 + Math.abs(body.round) * 4);
  pelvis.rotation.y += hips;
  torso.rotation.x += body.bendForward;
  torso.rotation.y += body.round - spin * body.steady - hips;
  torso.rotation.z -= body.bendSide;
  head.rotation.x += body.nod;
  head.rotation.z -= body.cant;
  // What it carries on its back is in the torso's directions, which are turned from the legs'.
  const [sin, cos] = [Math.sin(twist), Math.cos(twist)];
  back.rotation.x = -(body.trailBack * cos + body.trailSide * sin);
  back.rotation.z = body.trailSide * cos - body.trailBack * sin;
}

/** How far out from its joint the tips of a head and of what is on a back begin to bend, and how far they do. */
const HEAD_TIPS = { from: 1.3, far: 4 } as const;
const BACK_TIPS = { from: 1.3, far: 0.5 } as const;

/** Bends the tips of whatever is thin on its head and its back. `twist` and `look` are the turns of its torso and its head on that. */
export function whipTips(
  { whipBack, whipSide, round }: BodyMotion,
  twist: number,
  look: number,
  head: Skin,
  back: Skin | null,
): void {
  bend(head, whipBack, whipSide, twist + round + look, HEAD_TIPS);
  if (back) bend(back, whipBack, whipSide, twist + round, BACK_TIPS);
}

/** From the directions the legs face to those of a piece turned from them by `turn`. */
function bend(
  skin: Skin,
  back: number,
  side: number,
  turn: number,
  tips: { readonly from: number; readonly far: number },
): void {
  const sin = Math.sin(turn);
  const cos = Math.cos(turn);
  const x = (back * sin - side * cos) * tips.far;
  skin.bendTips(x, 0, -(back * cos + side * sin) * tips.far, tips.from);
}

/** Swings an arm from its shoulder. `side` is 1 for the mech's left arm and -1 for its right. */
export function swayArm(
  { shrug, thrust, ahead, out, bend }: ArmSway,
  side: 1 | -1,
  shoulder: Object3D,
  upper: Object3D,
  fore: Object3D,
  mount: Object3D,
  rests: Vector3,
): void {
  // What the shoulder carries goes with it, until it is levelled: see gunReach.ts.
  mount.quaternion.identity();
  mount.position.copy(rests);
  // The plate over the shoulder is pushed up and back by the arm under it, and the arm itself goes no further for it.
  const lifts = Math.max(0, out) * PLATE;
  const turns = ahead * PLATE;
  shoulder.rotation.z = side * lifts;
  shoulder.rotation.x -= turns;
  shoulder.position.y += shrug;
  shoulder.position.z = thrust;
  upper.rotation.x -= ahead - turns;
  upper.rotation.z += side * (out - lifts);
  fore.rotation.x -= bend;
}
