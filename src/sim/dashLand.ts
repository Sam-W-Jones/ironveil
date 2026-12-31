import { strikeRound, type BlastSettings } from './blast';
import type { MechStats } from './build';
import { isDashEnding } from './dash';
import type { World } from './world';

/**
 * A dash that ends in a blow (Phase 12: a dash's `land`): in the step it ends,
 * wherever that is, it strikes all round the mech as any blow of its kind does:
 * see blast.ts.
 */
export type LandSettings = BlastSettings;

/** Lands a dash that ends in this step. Returns how many enemies it hurt. */
export function landDash(world: World, stats: MechStats): number {
  const { land } = stats.dash;
  const { player, tally } = world;
  if (!land || !isDashEnding(player.dash, stats.dash)) return 0;
  tally.dashLandings += 1;
  return strikeRound(world, player, land, stats);
}
