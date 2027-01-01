import { Matrix4, Vector3, type Object3D } from 'three';
import type { LegsSpec } from './frame';

// Reused by every pose. See `Skeleton`.
const along = new Vector3();
const forward = new Vector3();
const pole = new Vector3();
const knee = new Vector3();
const xAxis = new Vector3();
const yAxis = new Vector3();
const zAxis = new Vector3();
const aside = new Vector3();
const basis = new Matrix4();

/** How far short of straight a leg stops, in model units: a straight one has no way to bend its knee. */
const SLACK = 0.02;

/** How steep a bone stands, as a sine, for its front to follow the toes alone. One that lies nearer to level than that turns its front up. */
const STEEP = 0.35;

/** What a leg needs to be laid out: its two lengths, and which way its knee bends. */
export type LegBones = Pick<LegsSpec, 'thigh' | 'shin' | 'knee'>;

/**
 * Lays a thigh and a shin from a hip to an ankle, with the knee bending the
 * way the toes point, or away from it for legs that bend backward. If the
 * ankle is farther than the leg reaches, it is drawn in along the same line,
 * so that a foot never comes off its shin. `raised` turns the knee upward as
 * well, for a body so low that its hips are no higher than its ankles: its
 * knees would point into the floor.
 */
export function layLeg(
  legs: LegBones,
  hip: Vector3,
  ankle: Vector3,
  toeOut: number,
  thigh: Object3D,
  shin: Object3D,
  raised = 0,
): void {
  along.copy(ankle).sub(hip);
  const longest = legs.thigh + legs.shin - SLACK;
  const reach = Math.min(along.length(), longest);
  along.normalize();
  ankle.copy(hip).addScaledVector(along, reach);
  forward.set(Math.sin(toeOut), 0, Math.cos(toeOut));
  // The knee moves straight out from the line between hip and ankle.
  pole.copy(forward).multiplyScalar(legs.knee);
  pole.y += raised;
  pole.addScaledVector(along, -pole.dot(along)).normalize();
  const down = (legs.thigh ** 2 + reach * reach - legs.shin ** 2) / (2 * reach);
  const out = Math.sqrt(Math.max(0, legs.thigh ** 2 - down * down));
  knee.copy(hip).addScaledVector(along, down).addScaledVector(pole, out);
  layBone(thigh, hip, knee);
  layBone(shin, knee, ankle);
}

/** Hangs a piece at `from`, reaching down to `to`, with its front turned the way the toes point. */
function layBone(bone: Object3D, from: Vector3, to: Vector3): void {
  yAxis.copy(from).sub(to).normalize();
  xAxis.copy(yAxis).cross(forward).normalize();
  // One that rises past level would turn its front to its back all at once: its side stays its side.
  if (xAxis.x * forward.z < xAxis.z * forward.x) xAxis.negate();
  // Level and splayed, its side by the toes would be straight up or straight down, and would jump from one to the other.
  const steep = Math.min(1, Math.abs(yAxis.y) / STEEP);
  aside.set(forward.z, 0, -forward.x);
  aside.addScaledVector(yAxis, -aside.dot(yAxis));
  if (steep < 1 && aside.lengthSq() > 1e-6) xAxis.lerp(aside.normalize(), 1 - steep).normalize();
  zAxis.copy(xAxis).cross(yAxis);
  bone.position.copy(from);
  bone.quaternion.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
}
