import type { MechStats } from './build';
import { looseShare, ventHeat } from './heat';
import { hitScale } from './hitScale';
import { createPulse, stepPulse, type Pulse, type PulseSettings } from './pulse';
import type { GearSlot } from './slots';
import { strikeArc } from './sweep';
import type { World } from './world';

/**
 * The vent (plan, Phase 4: the razor fins): Q throws off all the mech's heat
 * at once, an overheat too, and hurts the enemies near it by how much there
 * was. It recharges as the pulse does.
 */
export interface VentSettings extends PulseSettings {
  /** The damage of a vent from full heat. */
  readonly fullDamage: number;
}

export interface Vent extends Pulse {
  /** How much of the room above the heat's floor the last vent let out, from 0 to 1. */
  share: number;
}

export const createVent = (): Vent => ({ ...createPulse(), share: 0 });

/**
 * Runs the vent of the part in one slot for one step. With no heat to let out,
 * Q does nothing and uses nothing up. Returns how many enemies it hurt.
 */
export function stepVent(world: World, slot: GearSlot, pressed: boolean, stats: MechStats): number {
  const { player, tally } = world;
  const { vent } = player.backs[slot];
  const share = looseShare(player.weapon.heat, stats.heat);
  const settings = stats.backs[slot].vent;
  if (!stepPulse(vent, pressed && share > 0, settings) || !settings) return 0;
  vent.share = share;
  tally.vents += 1;
  // Before the heat is gone, which some cores hit harder with.
  const scale = hitScale(player, stats);
  ventHeat(player.weapon.heat, stats.heat);
  const { x, y } = player;
  const all = { x, y, reach: settings.radius, heading: 0, half: Math.PI };
  const damage = Math.max(1, Math.round(settings.fullDamage * share));
  return strikeArc(world.enemies, all, damage * scale, [], world.arena, world.tuning.enemies);
}
