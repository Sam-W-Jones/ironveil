import { perSlot, type GearSlot } from './slots';

/**
 * What the core and legs remember (Phase 12): the counts their upgrades keep.
 * It is on the player, so that a saved run keeps it.
 */
export interface Frame {
  /** Kills since you were last hit. */
  clean: number;
  /** Near misses since you were last hit. */
  misses: number;
  /** Whether the trigger was held in the last step. */
  held: boolean;
  /** Steps since a snap of the heat, or null before the first. */
  sinceSnap: number | null;
  /** Which arms owe a volley of three, after a snap. */
  readonly triple: Record<GearSlot, boolean>;
  /** Steps stood still. */
  still: number;
}

export const createFrame = (): Frame => ({
  clean: 0,
  misses: 0,
  held: false,
  sinceSnap: null,
  triple: perSlot(() => false),
  still: 0,
});
