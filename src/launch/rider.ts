import { Box3, Group, Mesh, Quaternion, Vector3, type Object3D } from 'three';
import type { MeshOptions } from '../models/bake';
import { FRAMES } from '../models/frame';
import { layLeg } from '../models/limb';
import { Mech, type MechChoice } from '../models/mech';
import { animateParts, SIDE_SIGN, SIDES, type PartDrive, type Side } from '../models/motion';
import type { Loose } from './acting';
import type { Stance } from './stance';

const RAD = Math.PI / 180;
/** How far a full squat of the skeleton's own sinks a mech, in model units. */
const SQUAT = 0.42;
/** What is under this height, in model units, is its feet, or whatever it stands on. */
const LOW = 1.25;

/** What the sled and the cameras need to know of a mech's size, standing. */
export interface Size {
  readonly top: number;
  readonly shoulder: number;
  /** From the middle to its widest point on either side. */
  readonly half: number;
  /** From the middle to the back of what it carries: below 0. */
  readonly behind: number;
  /** What stands on the floor, on each side. */
  readonly feet: Readonly<Record<Side, Box3>>;
  /** From the middle to the farthest corner of that. */
  readonly stands: number;
}

/** How far a box goes from the middle, along the floor. */
const farthest = ({ min, max }: Box3): number =>
  Math.hypot(Math.max(-min.x, max.x), Math.max(-min.z, max.z));

const from = new Quaternion();
const hip = new Vector3();
const ankle = new Vector3();

/** Your mech as the launch moves it. It stands on `root`'s origin, facing +z, whatever it stands on. */
export class Rider {
  readonly root = new Group();
  readonly mech: Mech;
  readonly size: Size;
  /** Whether it has two legs of the usual kind, which a stance can move. */
  readonly biped: boolean;

  constructor(choice: MechChoice, options: MeshOptions) {
    this.mech = new Mech(choice, options);
    const { rig } = this.mech;
    this.root.add(rig.root);
    // On anything else the pair is left out of the skeleton.
    this.biped = rig.nodes.leftThigh.children.length > 0;
    this.mech.pose(0);
    this.root.updateMatrixWorld(true);
    this.size = this.measure();
  }

  private measure(): Size {
    const box = new Box3().setFromObject(this.root, true);
    const feet = { left: new Box3(), right: new Box3() };
    const at = new Vector3();
    this.root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const places = node.geometry.getAttribute('position');
      for (let i = 0; i < places.count; i++) {
        at.fromBufferAttribute(places, i).applyMatrix4(node.matrixWorld);
        // A weapon that hangs low is not something it stands on.
        if (at.y < LOW && !this.held(node)) feet[at.x >= 0 ? 'left' : 'right'].expandByPoint(at);
      }
    });
    const shoulder = this.mech.rig.mounts.leftShoulder.getWorldPosition(new Vector3()).y;
    return {
      top: box.max.y,
      shoulder,
      half: Math.max(box.max.x, -box.min.x),
      behind: box.min.z,
      feet,
      stands: Math.max(farthest(feet.left), farthest(feet.right)),
    };
  }

  /** How far it is from its middle to its farthest point in a stance. */
  reachIn(stance: Stance): number {
    this.pose(stance, 0, 0, { still: true });
    this.root.updateMatrixWorld(true);
    const at = new Vector3();
    let far = 0;
    this.root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const places = node.geometry.getAttribute('position');
      for (let i = 0; i < places.count; i++) {
        at.fromBufferAttribute(places, i).applyMatrix4(node.matrixWorld);
        far = Math.max(far, Math.hypot(at.x, at.y - this.size.top * 0.5, at.z));
      }
    });
    return far;
  }

  private held(node: Object3D): boolean {
    const { left, right } = this.mech.parts;
    for (let at: Object3D | null = node; at; at = at.parent) {
      if (at === left?.root || at === right?.root) return true;
    }
    return false;
  }

  /** Puts it in `stance`, `time` seconds into its idle. `drive` is how its parts move, and `loose` what the air drags at. */
  pose(stance: Stance, time: number, dt: number, drive: PartDrive, loose?: Loose): void {
    const { mech, biped } = this;
    const { rig } = mech;
    rig.motion.squat = biped ? 0 : stance.down / SQUAT;
    if (loose) this.drag(loose);
    mech.pose(time);
    const { nodes } = rig;
    const { pelvis, torso, head } = nodes;
    if (biped) {
      pelvis.position.set(0, FRAMES[rig.choice.legs].legs.pelvis - stance.down, stance.ahead);
      pelvis.rotation.set(stance.nod * RAD, stance.turn * RAD, -stance.tip * RAD);
    } else {
      // What carries it sinks by itself, and tips less than a pair of hips would.
      pelvis.rotation.set(stance.nod * 0.4 * RAD, stance.turn * RAD, -stance.tip * 0.4 * RAD);
    }
    turnTo(torso, stance.own, stance.chestNod, stance.chestTurn, -stance.chestTip);
    turnTo(head, stance.own, stance.headNod, stance.headTurn, 0);
    for (const side of SIDES) this.arm(stance, side);
    if (biped) for (const side of SIDES) this.leg(stance, side);
    for (const part of Object.values(mech.parts)) {
      if (part) animateParts(part, time, dt, 1, drive);
    }
  }

  /** What hangs loose on it: the skeleton has a place for each of these. */
  private drag({ pack, whip, whipSide, leftPlate, rightPlate, tuck, trail }: Loose): void {
    const { body } = this.mech.rig.motion;
    Object.assign(body, { trailBack: pack, whipBack: whip, whipSide });
    body.arms.left.shrug = leftPlate;
    body.arms.right.shrug = rightPlate;
    Object.assign(body, { tuck, strideBack: trail, carried: tuck > 0 || trail > 0 ? 1 : 0 });
  }

  private arm(stance: Stance, side: Side): void {
    const { rig } = this.mech;
    const { nodes, mounts, motion } = rig;
    const w = SIDE_SIGN[side];
    const { own } = stance;
    const [upper, fore, grip] =
      side === 'left'
        ? [nodes.leftUpperArm, nodes.leftForeArm, mounts.leftGrip]
        : [nodes.rightUpperArm, nodes.rightForeArm, mounts.rightGrip];
    turnTo(
      upper,
      own,
      -stance[`${side}Raise`],
      -w * stance[`${side}Twist`],
      w * stance[`${side}Out`],
    );
    turnTo(fore, own, -stance[`${side}Bend`], 0, 0);
    // A weapon lies along the forearm, but for how it hangs by itself.
    const hang = 90 + stance[`${side}Wrist`] + motion.arms[side].droop * 20;
    turnTo(grip, own, hang, 0, 0);
  }

  private leg(stance: Stance, side: Side): void {
    const { nodes, choice } = this.mech.rig;
    const { legs } = FRAMES[choice.legs];
    const w = SIDE_SIGN[side];
    const [thigh, shin, foot] =
      side === 'left'
        ? [nodes.leftThigh, nodes.leftShin, nodes.leftFoot]
        : [nodes.rightThigh, nodes.rightShin, nodes.rightFoot];
    nodes.pelvis.updateMatrix();
    hip.set(w * legs.hip[0], legs.hip[1], 0).applyMatrix4(nodes.pelvis.matrix);
    const ahead = stance[`${side}Ahead`] * RAD;
    const out = w * stance[`${side}Side`] * RAD;
    ankle.set(Math.sin(out), -Math.cos(out) * Math.cos(ahead), Math.cos(out) * Math.sin(ahead));
    ankle.multiplyScalar((legs.thigh + legs.shin) * stance[`${side}Reach`]).add(hip);
    const { plant } = stance;
    ankle.lerp(
      stood.set(w * legs.stance[0], legs.ankle, legs.stance[side === 'left' ? 1 : 2]),
      plant,
    );
    foot.rotation.set(stance[`${side}Toe`] * (1 - plant) * RAD, w * legs.toeOut, 0);
    layLeg(legs, hip, ankle, w * legs.toeOut, thigh, shin);
    foot.position.copy(ankle);
  }

  dispose(): void {
    this.mech.dispose();
    this.root.removeFromParent();
  }
}

const stood = new Vector3();

/** Turns a joint `share` of the way from where it is to the given turns, in degrees. */
function turnTo(joint: Object3D, share: number, x: number, y: number, z: number): void {
  if (share <= 0) return;
  from.copy(joint.quaternion);
  joint.rotation.set(x * RAD, y * RAD, z * RAD);
  if (share < 1) joint.quaternion.slerp(from, 1 - share);
}
