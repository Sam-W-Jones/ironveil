import type { MechStats } from './build';
import { shedHeat } from './heat';
import type { World } from './world';

/**
 * What your parts make of the enemies you destroyed in a step, once for them
 * all. They are in `world.dead`, where they fell. A mech that is down gets none.
 */
export function afterKills({ player }: World, stats: MechStats, kills: number): void {
  if (kills === 0) return;
  shedHeat(player.weapon.heat, stats.heatPerKill * kills, stats.heat);
}
