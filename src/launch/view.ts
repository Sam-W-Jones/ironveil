import type { Act } from './acting';
import { mix } from './curve';
import type { Size } from './rider';
import type { Cues } from './timeline';

export type Point = [x: number, y: number, z: number];

/** Where the camera is, what it looks at, how wide it sees and how far it leans to its left, both in degrees. */
export interface View {
  readonly at: Point;
  readonly to: Point;
  readonly fov: number;
  readonly roll: number;
  /** How much it follows what is in the middle of the picture, from 0 to 1: that is not smeared as it turns. */
  readonly follows?: number;
}

/** The places on the mech that the close shots look at, as it stands. */
export interface Spots {
  readonly head: Point;
  readonly chest: Point;
  readonly back: Point;
  /** The middle of the forearm whose weapon is tried, and the side it is on. */
  readonly arm: Point;
  readonly armSide: 1 | -1;
  /** Its head on the ride, bent low as it is. */
  readonly driven: Point;
  /** How far it reaches from its middle as it falls, arms out. */
  readonly reach: number;
}

/** What a shot needs to know. */
export interface Scene {
  readonly ms: number;
  readonly cues: Cues;
  readonly act: Act;
  readonly size: Size;
  readonly spots: Spots;
  readonly side: 1 | -1;
}

/** One shot: how it is framed, by how far into it this is. */
export type Framing = (scene: Scene, share: number) => View;

export const blend = (from: View, to: View, share: number): View => ({
  at: from.at.map((v, i) => mix(v, to.at[i], share)) as Point,
  to: from.to.map((v, i) => mix(v, to.to[i], share)) as Point,
  fov: mix(from.fov, to.fov, share),
  roll: mix(from.roll, to.roll, share),
});

/** Its size beside the usual one's, for how far off the camera stands. */
export const bulk = ({ size }: Scene): number => Math.max(0.92, Math.min(1.3, size.top / 11.6));
