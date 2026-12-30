import type { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Act } from './acting';
import type { Size } from './rider';
import type { Cues } from './timeline';

/** What the air's shots need to know. */
export interface Weather {
  readonly ms: number;
  /** The picture's own time, in seconds. */
  readonly time: number;
  readonly cues: Cues;
  readonly act: Act;
  readonly size: Size;
  readonly side: 1 | -1;
  /** Where its back is, for the vents. */
  readonly back: Vector3;
  readonly tuning: Tuning;
}
