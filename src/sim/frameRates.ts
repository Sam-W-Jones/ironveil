import type { PatternDef } from '../data/schemas';
import type { MechStats } from './build';
import { heatHardness, redlineRate } from './heatQuirks';
import { wagerHardness } from './hitQuirks';
import { plantedRate } from './standQuirks';
import type { World } from './world';

/** How many times as fast the arms fire now: for the core at its limit, and legs that stand. */
export const fireRateScale = ({ player }: World, stats: MechStats): number =>
  redlineRate(player.weapon.heat, stats.heat, stats.quirks.redline) *
  plantedRate(player, stats.quirks);

/** How many times as hard the arms hit now: for the heat, and the near misses. */
export const hitScale = (world: World, stats: MechStats): number =>
  heatHardness(world, stats) * wagerHardness(world, stats);

/** A pattern whose shells land that many times as hard: what a lobbed shell does is its pattern's own, not its shot's. */
export const landingHarder = (pattern: PatternDef, hard: number): PatternDef =>
  pattern.lob && hard !== 1
    ? { ...pattern, lob: { ...pattern.lob, landDamage: pattern.lob.landDamage * hard } }
    : pattern;
