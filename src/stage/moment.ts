import type { Tuning } from '../config/tuning';
import type { MeshOptions } from '../models/bake';
import type { MechStats } from '../sim/build';
import type { World } from '../sim/world';
import type { FightMarks } from './fightMarks';
import type { FloorPicture } from './scenes/slabs';
import type { Space } from './space';
import type { Staging } from './staging';

/** One drawn moment of the fight, and what everything on the stage draws itself with. */
export interface Moment {
  readonly world: World;
  readonly stats: MechStats;
  readonly tuning: Tuning;
  readonly space: Space;
  readonly marks: FightMarks;
  /** How far the present is between the last two steps, from 0 to 1. */
  readonly alpha: number;
  /** The simulation's clock now, in seconds. It runs on behind the refit bay, but `dt` does not. */
  readonly time: number;
  /** How far that clock has moved since the last moment. */
  readonly dt: number;
  /** How models are drawn at this quality. */
  readonly mesh: MeshOptions;
  /** The floor's own picture, for what a scene breaks out of it. */
  readonly floor?: FloorPicture | null;
  /** The scripted scene that has the stage, if one plays. */
  readonly staging?: Staging | null;
}

/**
 * Whether a scripted scene shows your mech with nothing about it of how the
 * fight stands: what its parts have thrown or sent out is back on it then.
 */
export const isBare = ({ staging }: Moment): boolean => staging != null && staging.back <= 0;
