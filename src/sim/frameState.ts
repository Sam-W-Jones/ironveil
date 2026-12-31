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
  /** Whether the heat has run high since it was last right down. Only a core that snaps counts it. */
  hot: boolean;
  /** Which arms owe a volley of three, after a snap. */
  readonly triple: Record<GearSlot, boolean>;
  /** Steps stood still. */
  still: number;
}

export const createFrame = (): Frame => ({
  clean: 0,
  misses: 0,
  hot: false,
  triple: perSlot(() => false),
  still: 0,
});
