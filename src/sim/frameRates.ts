import type { MechStats } from './build';
import { redlineRate } from './heatQuirks';
import { plantedRate } from './standQuirks';
import type { World } from './world';

/** How many times as fast the arms fire now: for the core at its limit, and legs that stand. How hard they hit is in hitScale.ts. */
export const fireRateScale = ({ player }: World, stats: MechStats): number =>
  redlineRate(player.weapon.heat, stats.heat, stats.quirks.redline) *
  plantedRate(player, stats.quirks);
