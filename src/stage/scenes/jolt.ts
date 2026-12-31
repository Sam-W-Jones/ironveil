import type { Vector3 } from 'three';
import type { Tuning } from '../../config/tuning';
import type { Rect } from '../../data/schemas';
import { depthOf, type Space } from '../space';
import type { Jolt } from '../staging';

/** The blow of a scene: where on the stage, when, in seconds of the scene, how hard, and how far it is felt, in model units. */
export interface Blow {
  readonly at: Vector3;
  readonly when: number;
  readonly strength: number;
  readonly reach: number;
}

/** What is thrown up hops once more, by this share of the first time, and tips this far, in radians. */
const AGAIN = 0.32;
const TIPS = 0.075;

/** How a crate has jumped at a blow, by the scene's clock: the nearest first, and highest. Null while it stands. */
export function joltOf(
  { at, when, strength, reach }: Blow,
  rect: Rect,
  time: number,
  space: Space,
  unit: number,
  { jump, jumpMs, runs }: Tuning['sceneFloor'],
): Jolt | null {
  const dx = rect.x + rect.w / 2 - at.x;
  const dz = depthOf(space, rect.y + rect.h / 2) - at.z;
  const far = Math.hypot(dx, dz) / unit;
  const share = strength * (1 - far / reach);
  const since = time - when - far / runs;
  if (share <= 0 || since <= 0) return null;
  // A smaller hop is a shorter one, as with anything that falls.
  const long = (jumpMs / 1000) * Math.sqrt(share);
  const again = long * Math.sqrt(AGAIN);
  if (since >= long + again) return null;
  const first = since < long;
  const u = first ? since / long : (since - long) / again;
  const high = jump * share * (first ? 1 : AGAIN) * 4 * u * (1 - u);
  return { up: high * unit, tip: TIPS * share * Math.sin((since / (long + again)) * Math.PI * 3) };
}
