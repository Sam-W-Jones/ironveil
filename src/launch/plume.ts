import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { flightAt, POSE_AT, type Act } from './acting';
import { mix, settle, span } from './curve';
import { BARREL } from './railKits';
import type { Size } from './rider';
import type { Cues, ShotName } from './timeline';

/**
 * The one long flame behind the mech as it flies. Several thin jets that cross the picture as it
 * turns are a flicker over all they cross; this lies along the way it came, so it keeps its place.
 */
export interface Plume {
  /** Where it leaves the mech, and from there to its end. */
  readonly at: Vector3;
  readonly way: Vector3;
  /** How bright it is, beside its full strength, and how wide, as a share of how far off it is. */
  glow: number;
  wide: number;
}

export const createPlume = (): Plume => ({
  at: new Vector3(),
  way: new Vector3(),
  glow: 0,
  wide: 0,
});

/** What the flame needs to know of a moment. */
export interface Flown {
  readonly shot: ShotName;
  readonly ms: number;
  readonly cues: Cues;
  readonly act: Act;
  readonly size: Size;
}

const came = { y: 0, z: 0 };
/** How far down its fall the trail begins. */
const SHORT = 7;

/** Works out the flame at a moment, or gives back null where there is none: it is lit out of the muzzle, and again in the dive. */
export function plumeAt(
  out: Plume,
  { shot, ms, cues, act, size }: Flown,
  look: Tuning['launchFlame'],
): Plume | null {
  const { at, way } = out;
  const middle = size.top * 0.5;
  if (shot === 'out') {
    out.wide = look.plumeWidth;
    const beats = (ms - cues.muzzle) / cues.beat;
    out.glow = settle(span(beats, 0.12, 0.6));
    // From its hips, wherever those are as it turns, back between its legs along its way.
    const legs = -size.top * 0.06;
    at.set(act.x, act.y + middle, act.z);
    flightAt(Math.max(0, beats - 0.6), came);
    way.set(0, came.y + BARREL.axis, came.z).sub(at);
    at.y += Math.cos(act.pitch) * legs;
    at.z += Math.sin(act.pitch) * legs;
    way.setLength(Math.min(way.length(), look.plumeLength));
    return out.glow > 0 ? out : null;
  }
  if (shot !== 'dive') return null;
  const gone = span(ms, cues.dive + cues.beat * 0.35, cues.end);
  // It narrows as it falls away, though not as fast as what is truly so far off.
  out.wide = look.trailWidth * mix(1, look.trailEnd, gone);
  out.glow = settle(span(gone, 0, 0.3));
  if (gone <= 0) return null;
  at.set(act.x, act.y + middle, act.z);
  // Up the way it fell, to a place that stays where it is: so it only ever lengthens. It ends short of the lens.
  way.set(0, middle, POSE_AT).sub(at);
  way.setLength(Math.max(0.1, way.length() - SHORT));
  return out;
}
