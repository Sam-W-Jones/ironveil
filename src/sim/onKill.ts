import type { MechStats } from './build';
import { gearKills, isWhiteHot } from './gearStep';
import { shedHeat } from './heat';
import { onKills } from './hitQuirks';
import { rushAgain } from './rush';
import type { World } from './world';

/**
 * What your parts make of the enemies you destroyed in a step, once for them
 * all. They are in `world.dead`, where they fell. A mech that is down gets none.
 */
export function afterKills(world: World, stats: MechStats, kills: number): void {
  if (kills === 0) return;
  const { player } = world;
  // Before any heat is taken off.
  const wasHot = isWhiteHot(world, stats);
  rushAgain(world, stats);
  shedHeat(player.weapon.heat, stats.heatPerKill * kills, stats.heat);
  onKills(world, stats, kills, world.dead.filter(({ owner }) => owner === null).length);
  gearKills(world, stats, wasHot);
}
