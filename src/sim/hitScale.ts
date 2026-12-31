import type { MechStats } from './build';
import { speedHardness, type Mover } from './drift';

/**
 * How many times as hard your mech hits in this step: for the speed of legs
 * that drift. Everything it does to an enemy by its own force goes through
 * this once, and only once: a shot as it is fired, with all that bursts from it
 * (see Muzzle in patterns.ts), and a blow where it lands. What is not its own
 * force does not: floor left burning, an enemy's bullets turned back, and
 * whatever is a share of a hit that has been through here already.
 */
export const hitScale = (player: Mover, stats: Pick<MechStats, 'player'>): number =>
  speedHardness(player, stats);
