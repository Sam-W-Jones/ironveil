import type { BackPart, Point } from '../data/schemas';
import type { Aimed } from './aiming';
import type { MechStats } from './build';
import { doublesOf } from './doubles';
import { flare, type Beam } from './gear';
import { isOverheated, overheat, shedHeat } from './heat';
import type { Bearing } from './mounts';
import { hotStep } from './pyrometer';
import { damageOf } from './shots';
import { isTarget } from './enemy';
import { isClear } from './sight';
import { GEAR_SLOTS, type GearSlot, type PerSlot } from './slots';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { GunSettings } from './weapon';
import { backAs, servedBy } from './worn';
import type { World } from './world';

/**
 * The capacitor bank. While the trigger is held, beam arms fire into it, and it
 * fills. Letting go turns all of it into one wide beam: see beams.ts.
 */

type Bank = Extract<BackPart, { behaviour: 'bank' }>;

/** How far a beam looks for an enemy to go to. */
export const BEAM_REACH = 2000;
/** A beam is never thinner than this to each side. */
const THINNEST = 5;

/** Puts one shot of an arm in the bank, `hard` times as hard as it is: so the beam is as hard as each was when it was fired. */
export function bankShot(
  world: World,
  settings: GunSettings,
  stats: MechStats,
  hard: number,
): void {
  const into = settings.now?.banks;
  const part = into && backAs(stats, into, 'bank');
  const pattern = world.content.patterns.get(settings.patternId ?? '');
  if (!part || !pattern) return;
  const each = damageOf(world, settings, stats, pattern.damage, 1);
  const shot = each * pattern.bulletsPerVolley * pattern.volleys;
  world.player.backs[into].gear.store += shot * part.gain * hard;
}

/** How full a bank is, from 0 to 1. */
export const fillOf = ({ player }: Pick<World, 'player'>, slot: GearSlot, part: Bank): number =>
  Math.min(1, player.backs[slot].gear.filling / stepsIn(part.fullMs));

/** Fills the banks while the trigger is held, and lets them go when it is not. */
export function loosenBanks(world: World, stats: MechStats, targets: PerSlot<Aimed | null>): void {
  const { player } = world;
  const { heat } = player.weapon;
  for (const slot of GEAR_SLOTS) {
    const { gear } = player.backs[slot];
    const part = backAs(stats, slot, 'bank');
    if (!part) {
      gear.store = gear.filling = 0;
      continue;
    }
    if (gear.store <= 0) {
      gear.filling = 0;
      continue;
    }
    const full = stepsIn(part.fullMs);
    if (player.gear.held) {
      const before = gear.filling;
      const most = full + (part.overcharge ? stepsIn(part.overcharge.afterMs) : 0);
      if (!isOverheated(heat) || gear.filling >= full) gear.filling += 1;
      if (!part.overcharge) gear.filling = Math.min(full, gear.filling);
      if (before < full && gear.filling >= full) flare(world, 'loaded', player);
      if (!part.overcharge || gear.filling < most) continue;
      loose(world, slot, part, stats, targets, true);
      overheat(heat, stats.heat);
      continue;
    }
    loose(world, slot, part, stats, targets, false);
  }
}

/** Turns what a bank holds into a beam, or one for each enemy in reach. Your mechs across the room let theirs go with you: see doubles.ts. */
function loose(
  world: World,
  slot: GearSlot,
  part: Bank,
  stats: MechStats,
  targets: PerSlot<Aimed | null>,
  round: boolean,
): void {
  const { player, field, enemies, arena, tuning } = world;
  const { gear } = player.backs[slot];
  const { x, y } = player;
  const arm = servedBy(part, stats).at(0) ?? slot;
  const at = targets[arm] ?? player.gear.aimAt;
  const seen = part.split
    ? enemies
        .filter((enemy) => isTarget(enemy, tuning.enemies) && isClear(player, enemy, 0, arena))
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
        .slice(0, tuning.together.mostBeams)
    : [];
  const waysFrom = (mech: Bearing): number[] => {
    const wayTo = (to: Point): number => Math.atan2(to.y - mech.y, to.x - mech.x);
    return seen.length > 0 ? seen.map(wayTo) : [at ? wayTo(at) : mech.aim];
  };
  const share = fillOf(world, slot, part);
  const wide = part.halfWidth * share * (hotStep(world, stats)?.size ?? 1);
  const lasts = stepsIn(round && part.overcharge ? part.overcharge.turnMs : part.beamMs);
  const letGo = (mech: Bearing, who: number, does: number): void => {
    const ways = waysFrom(mech);
    // Legs that fire both ways do it with this too, and no beam is the less for it.
    const both = stats.guns[arm]?.behind ? [...ways, ...ways.map((way) => way + Math.PI)] : ways;
    for (const angle of both) {
      const beam: Beam = {
        ...{ who, x: mech.x, y: mech.y, angle, slot: arm, length: 0, age: 0, struck: [] },
        turn: round ? (2 * Math.PI) / lasts : 0,
        halfWidth: Math.max(THINNEST, wide / Math.sqrt(ways.length)),
        damage: (gear.store * does) / ways.length,
        steps: Math.ceil(lasts),
      };
      field.beams.push(beam);
    }
  };
  letGo(player, 0, 1);
  for (const [k, { double, does }] of doublesOf(world, stats).entries()) letGo(double, k + 1, does);
  flare(world, 'beam', player, share, waysFrom(player)[0]);
  gear.store = gear.filling = 0;
}

/** With no beam arm to fill it, a bank cools the others while you hold your fire. */
export function coolBanks({ player }: World, stats: MechStats): void {
  const { heat } = player.weapon;
  if (player.gear.held || isOverheated(heat)) return;
  for (const slot of GEAR_SLOTS) {
    const part = backAs(stats, slot, 'bank');
    if (!part || servedBy(part, stats).length > 0) continue;
    shedHeat(heat, (stats.heat.coolRate * part.cooling) / STEPS_PER_SECOND, stats.heat);
  }
}
