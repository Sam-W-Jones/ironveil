import type { AbilityState } from './abilities';
import type { MechStats } from './build';
import type { Player } from './player';
import { pulseCharge } from './pulse';
import type { GearSlot } from './slots';
import { stepsIn } from './time';
import { backAs, servedBy } from './worn';

/**
 * What the HUD's last row says of the back parts of Phase 12: a rack's rounds
 * and a bank as it fills, which Q has nothing to do with, and what Q does with
 * the drones of a cradle or with jets that lift.
 */
export function gearAbility(
  { backs, gear: { held } }: Player,
  slot: GearSlot,
  stats: MechStats,
): Omit<AbilityState, 'slot'> | null {
  const { gear } = backs[slot];
  const rack = backAs(stats, slot, 'rack');
  if (rack) {
    const lone = servedBy(rack, stats).length === 0;
    const charge = lone
      ? 1 - gear.wait / Math.max(1, stepsIn(rack.lone.everyMs))
      : (gear.rounds ?? rack.rounds) / rack.rounds;
    return { kind: 'rack', charge, active: false, passive: !rack.ripple };
  }
  const bank = backAs(stats, slot, 'bank');
  if (bank && servedBy(bank, stats).length > 0) {
    const charge = Math.min(1, gear.filling / stepsIn(bank.fullMs));
    return { kind: 'bank', charge: held ? charge : 0, active: false, passive: true };
  }
  const expend = backAs(stats, slot, 'cradle')?.expend;
  if (expend) {
    const charge = gear.away === null ? 1 : Math.min(1, gear.away / stepsIn(expend.rebuildMs));
    return { kind: 'drones', charge, active: false };
  }
  const updraft = backAs(stats, slot, 'jets')?.updraft;
  if (!updraft) return null;
  return { kind: 'lift', charge: pulseCharge(gear.press, updraft), active: gear.lift !== null };
}
