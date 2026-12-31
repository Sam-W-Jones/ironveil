import type { MechStats } from './build';
import { dragIn, flyBlades, startHot } from './fins';
import { flare } from './gear';
import { looseShare, ventHeat } from './heat';
import { hitScale } from './hitScale';
import { createPulse, stepPulse, type Pulse, type PulseSettings } from './pulse';
import type { GearSlot } from './slots';
import { strikeArc } from './sweep';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * The vent (plan, Phase 4: the razor fins): Q throws off all the mech's heat
 * at once, an overheat too, and hurts the enemies near it by how much there
 * was. It recharges as the pulse does.
 */
export interface VentSettings extends PulseSettings {
  /** The damage of a vent from full heat. */
  readonly fullDamage: number;
  /** The heat flies out as bullets of a pattern, and `most` of them from full heat. */
  readonly blades?: { readonly patternId: string; readonly most: number };
  /** It drags in the enemies within a radius for this long before it goes off. */
  readonly drags?: { readonly radius: number; readonly ms: number };
}

export interface Vent extends Pulse {
  /** How much of the room above the heat's floor the last vent let out, from 0 to 1. */
  share: number;
}

export const createVent = (): Vent => ({ ...createPulse(), share: 0 });

/**
 * Runs the vent of the part in one slot for one step. With no heat to let out,
 * Q does nothing and uses nothing up. One that drags first goes off when it has
 * dragged. Returns how many enemies it hurt.
 */
export function stepVent(world: World, slot: GearSlot, pressed: boolean, stats: MechStats): number {
  const { vent, gear } = world.player.backs[slot];
  const share = looseShare(world.player.weapon.heat, stats.heat);
  const settings = stats.backs[slot].vent;
  const starts = stepPulse(vent, pressed && share > 0 && gear.drag === null, settings);
  if (!settings) {
    gear.drag = null;
    return 0;
  }
  if (starts) {
    vent.share = share;
    if (!settings.drags) return letOut(world, settings, vent, stats);
    gear.drag = 0;
    flare(world, 'drag', world.player, settings.drags.radius);
  }
  if (gear.drag === null || !settings.drags) return 0;
  gear.drag += 1;
  dragIn(world, settings.drags);
  if (gear.drag < stepsIn(settings.drags.ms)) return 0;
  gear.drag = null;
  // The heat may have gone up or down since the press.
  vent.share = Math.max(share, vent.share);
  vent.age = 0;
  return letOut(world, settings, vent, stats);
}

/** The blast itself, of the share of the heat there was. */
function letOut(world: World, settings: VentSettings, { share }: Vent, stats: MechStats): number {
  const { player, tally } = world;
  tally.vents += 1;
  // Before the heat is gone, which some cores hit harder with.
  const scale = hitScale(player, stats);
  ventHeat(player.weapon.heat, stats.heat);
  startHot(world, stats);
  if (settings.blades) flyBlades(world, settings.blades, share, scale);
  const { x, y } = player;
  const all = { x, y, reach: settings.radius, heading: 0, half: Math.PI };
  const damage = Math.max(1, Math.round(settings.fullDamage * share));
  return strikeArc(world.enemies, all, damage * scale, [], world.arena, world.tuning.enemies);
}
