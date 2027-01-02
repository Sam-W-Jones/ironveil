import type { BackPart, PatternDef, Point } from '../data/schemas';
import type { Aimed } from './aiming';
import type { MechStats } from './build';
import { doublesOf } from './doubles';
import { isTarget } from './enemy';
import { flare } from './gear';
import { isOverheated, shedHeat } from './heat';
import type { Bearing } from './mounts';
import { hotStep } from './pyrometer';
import { addBeam, BEAM_REACH, heldBy } from './rays';
import { isClear } from './sight';
import { GEAR_SLOTS, type GearSlot, type PerSlot } from './slots';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { GunSettings } from './weapon';
import { backAs, servedBy } from './worn';
import type { World } from './world';

/**
 * The capacitor bank. A share of every shot of your beam arms goes into it, and
 * once they have fired for long enough to fill it, it fires by itself: one wide
 * beam along your aim (see beams.ts). What it holds when you stop it keeps for a
 * few seconds.
 */

type Bank = Extract<BackPart, { behaviour: 'bank' }>;

/** A beam is never thinner than this to each side. */
const THINNEST = 5;

/** Puts its share of a shot in the bank the arm feeds, `each` being what one of its bullets does. Returns the share that is left to the shot. */
export function bankShot(
  world: World,
  settings: GunSettings,
  stats: MechStats,
  { bulletsPerVolley, volleys }: PatternDef,
  each: number,
): number {
  const into = settings.now?.banks;
  const part = into && backAs(stats, into, 'bank');
  if (!part) return 1;
  world.player.backs[into].gear.store += each * bulletsPerVolley * volleys * part.share * part.gain;
  return 1 - part.share;
}

/** How full a bank is, from 0 to 1. */
export const fillOf = ({ player }: Pick<World, 'player'>, slot: GearSlot, part: Bank): number =>
  Math.min(1, player.backs[slot].gear.filling / stepsIn(part.fullMs));

/** Fills the banks while the arms that feed them fire, fires each that is full, and empties one left too long. */
export function stepBanks(world: World, stats: MechStats, targets: PerSlot<Aimed | null>): void {
  const { player, tuning } = world;
  const locked = isOverheated(player.weapon.heat);
  for (const slot of GEAR_SLOTS) {
    const { gear } = player.backs[slot];
    const part = backAs(stats, slot, 'bank');
    if (!part) {
      // A rack counts its own wait by the same number.
      gear.store = gear.filling = 0;
      continue;
    }
    if (gear.store <= 0) {
      gear.filling = gear.wait = 0;
      continue;
    }
    if (!player.gear.held || locked) {
      gear.wait -= 1;
      if (gear.wait <= 0) gear.store = gear.filling = 0;
      continue;
    }
    gear.wait = Math.ceil(stepsIn(part.keepMs));
    const full = Math.ceil(stepsIn(part.fullMs));
    gear.filling += 1;
    // Told a moment ahead, as it goes by itself.
    if (gear.filling === full - Math.ceil(stepsIn(tuning.together.bankWarnMs))) {
      flare(world, 'loaded', player);
    }
    if (gear.filling >= full) discharge(world, slot, part, stats, targets);
  }
}

/** Turns what a bank holds into a beam, or one for each enemy in reach. Your mechs across the room fire theirs with you: see doubles.ts. */
function discharge(
  world: World,
  slot: GearSlot,
  part: Bank,
  stats: MechStats,
  targets: PerSlot<Aimed | null>,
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
  const wide = part.halfWidth * (hotStep(world, stats)?.size ?? 1);
  const steps = Math.ceil(stepsIn(part.turnMs ?? part.beamMs));
  // One that goes round, or to an enemy, keeps its own way. Any other turns as you do.
  const follows = part.turnMs === undefined && seen.length === 0;
  const fire = (mech: Bearing, who: number, does: number): void => {
    const ways = waysFrom(mech);
    // Legs that fire both ways do it with this too, and no beam is the less for it.
    const both = stats.guns[arm]?.behind ? [...ways, ...ways.map((way) => way + Math.PI)] : ways;
    for (const angle of both) {
      const hold = heldBy(mech, mech.x, mech.y, angle);
      addBeam(field.beams, {
        ...{ who, x: mech.x, y: mech.y, angle, slot: arm, barrel: 0, range: BEAM_REACH },
        hold: follows ? hold : { ...hold, toe: null },
        turn: part.turnMs === undefined ? 0 : (2 * Math.PI) / steps,
        halfWidth: Math.max(THINNEST, wide / Math.sqrt(ways.length)),
        damage: (gear.store * does) / ways.length,
        ...{ steps, fade: 0, burst: null, thin: false },
      });
    }
  };
  fire(player, 0, 1);
  for (const [k, { double, does }] of doublesOf(world, stats).entries()) fire(double, k + 1, does);
  flare(world, 'beam', player, 1, waysFrom(player)[0]);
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
