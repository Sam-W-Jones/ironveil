import type { MechStats } from './build';
import { speedHardness } from './drift';
import type { Player } from './player';

/**
 * How many times as hard your mech hits in this step: for the speed of legs
 * that drift, the heat you run and the near misses since you were hit. Each is
 * 1 without the part it is of. Everything the mech does to an enemy by its own
 * force goes through this once, and only once: a shot as it is fired, with all
 * that bursts from it (see Muzzle in patterns.ts), and a blow where it lands.
 * What is not its own force does not: floor left burning, an enemy's bullets
 * turned back, and whatever is a share of a hit that has been through here
 * already.
 */
export const hitScale = (player: Player, stats: MechStats): number =>
  speedHardness(player, stats) * heatHardness(player, stats) * wagerHardness(player, stats);

/** For the heat you run (Phase 12: a core's `heatDamage`): 1 cold. */
export function heatHardness({ weapon }: Player, { heat, quirks }: MechStats): number {
  if (quirks.heatDamage === undefined) return 1;
  return 1 + quirks.heatDamage * Math.min(1, weapon.heat.value / heat.capacity);
}

/** For the near misses since you were hit (a core's `wager`): 1 with none. */
export function wagerHardness({ frame }: Player, { quirks }: MechStats): number {
  const { wager } = quirks;
  return wager ? 1 + wager.perMiss * Math.min(wager.most, frame.misses) : 1;
}
