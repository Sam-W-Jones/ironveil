import { isDown, mendPips, pipsLeft } from './armour';
import type { MechStats } from './build';
import { giveCharge } from './dash';
import { showRing } from './blast';
import { sprayFrom } from './sprays';
import type { World } from './world';

/**
 * What cores do about hits and kills (Phase 12: the upgrades of the cores):
 * throw a plate when a pip goes, put one back for kills, give the dashes back
 * for a kill, and count your near misses, which harden your hits: see
 * hitScale.ts. Each is a field of the core's `quirk` and does nothing without it.
 */

/** Counts a near miss. */
export function noteMiss({ player }: World, { quirks }: MechStats): void {
  if (quirks.wager) player.frame.misses = Math.min(quirks.wager.most, player.frame.misses + 1);
}

/**
 * What a hit that landed does. `pipsBefore` is what was left before it: a plate
 * flies from the mech if a pip went, outward all round.
 */
export function afterHit(world: World, stats: MechStats, pipsBefore: number): void {
  const { player } = world;
  const { frame, armour } = player;
  frame.clean = 0;
  frame.misses = 0;
  const { shedPlate } = stats.quirks;
  if (!shedPlate || pipsLeft(armour, stats.armour) >= pipsBefore) return;
  sprayFrom(world, shedPlate.patternId, player, player.aim, stats);
}

/**
 * What a step's kills give. A mech that is down gets nothing. `own` of them had
 * come by themselves: only those mend a pip, or what a boss calls in would be
 * armour without end.
 */
export function onKills(world: World, stats: MechStats, kills: number, own = kills): void {
  const { player } = world;
  const { killDashes, rebuild } = stats.quirks;
  if (kills === 0 || isDown(player.armour)) return;
  if (killDashes && player.dash.spent > 0) {
    giveCharge(player.dash, player.dash.spent);
    // From what fell to you, so that it is plain what gave them back.
    showRing(world, player, world.tuning.gear.markRadius, world.dead[0]);
  }
  if (!rebuild || own === 0) return;
  const { frame, armour } = player;
  frame.clean += own;
  if (frame.clean < rebuild.kills) return;
  // With nothing to mend the count stays full, and the hit that takes a pip starts it again.
  if (pipsLeft(armour, stats.armour) >= stats.armour.pips) frame.clean = rebuild.kills;
  else {
    mendPips(armour, 1, stats.armour);
    frame.clean -= rebuild.kills;
    showRing(world, player, world.tuning.gear.markRadius);
  }
}
