import { aegisCharge, stepAegis } from './aegis';
import type { Point } from '../data/schemas';
import type { Back } from './backs';
import type { MechStats } from './build';
import { landDash } from './dashLand';
import type { ExchangeSettings } from './exchange';
import { ramThrough } from './dashRam';
import { sweepNow } from './edge';
import { burn } from './fires';
import { grindBullets } from './grind';
import { ramWithShield } from './shieldRam';
import { grind } from './standQuirks';
import { stepGuard } from './guard';
import { stepMelee } from './melee';
import { guardOnce, landed } from './meleeHit';
import type { Enemy } from './enemy';
import { gearAbility } from './gearAbility';
import { guardGear, strikeGear } from './gearStep';
import type { Player } from './player';
import type { BackStats } from './partStats';
import { clearBullets, pulseCharge, stepPulse, type Pulse } from './pulse';
import { stepShields } from './shield';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { isStill } from './stillness';
import { cutBullets, isSweeping, strikeArc } from './sweep';
import { sweepDoubles } from './doubles';
import { hitScale } from './hitScale';
import { turnBack, turnOutward } from './turned';
import { stepVent } from './vent';
import { raiseWard } from './wards';
import type { World } from './world';

/**
 * What the mech does besides shooting: its blades, its shields and Q's
 * abilities, in the two places of a step where they belong. `ability` is
 * whether Q was pressed, and every back part that is ready answers it. A mech
 * that is down does none of it, but its recharges go on.
 */

/**
 * What hurts enemies up close: blades and the other melee arms, the vent, what a
 * dash does to them, and the floor it has left burning. It runs before your
 * bullets hit, so whatever dies of either is counted and pays out together.
 */
export function strike(
  world: World,
  ability: boolean,
  up: boolean,
  aimAt: Point | null,
  stats: MechStats,
): void {
  const { player, enemies, arena, tally, tuning } = world;
  // First, since a rush that arrives sets the blades off too.
  stepMelee(world, ability, up, aimAt, stats);
  const scale = hitScale(player, stats);
  for (const slot of GEAR_SLOTS) {
    const arm = stats.guns[slot];
    const settings = arm?.sweep;
    const { sweep } = player.weapon.guns[slot];
    if (!up || !settings || !isSweeping(sweep, settings)) continue;
    const { x, y } = player;
    const { radius, damage } = sweepNow(sweep, settings, arm, stats.guns);
    const arc = { x, y, reach: radius, heading: sweep.angle, half: settings.half };
    const { cuts, turns } = settings;
    const { struck } = sweep;
    const lands = (enemy: Enemy): void =>
      landed(world, arm, enemy, stats, guardOnce(struck.length === 1));
    const hard = damage * scale;
    tally.enemyHits += strikeArc(enemies, arc, hard, struck, arena, tuning.enemies, lands);
    const turn = turns ? (i: number): void => turnBack(world, i) : undefined;
    if (cuts) tally.cuts += cutBullets(world.enemyBullets, arc, turn);
  }
  if (up) tally.enemyHits += sweepDoubles(world, stats);
  for (const slot of GEAR_SLOTS) {
    tally.enemyHits += stepVent(world, slot, ability && up, stats);
  }
  tally.enemyHits += strikeGear(world, up, stats);
  if (up) tally.enemyHits += ramThrough(world, stats) + landDash(world, stats);
  if (up) tally.enemyHits += ramWithShield(world, stats) + grind(world, stats);
  tally.enemyHits += burn(world);
}

/**
 * What keeps bullets off the mech. It runs last before the hits, so it stops
 * even the bullets fired this step.
 */
export function guard(world: World, ability: boolean, up: boolean, stats: MechStats): void {
  const { player, tally } = world;
  const pressed = ability && up;
  for (const slot of GEAR_SLOTS) {
    const back = player.backs[slot];
    const { pulse, stillness, aegis } = stats.backs[slot];
    if (stepPulse(back.pulse, pressed, pulse) && pulse) {
      const turn = pulse.turns ? (i: number): void => turnOutward(world, i) : undefined;
      clearBullets(world.enemyBullets, player.x, player.y, pulse.radius, turn);
      if (pulse.staysMs !== undefined) raiseWard(world, 'ring', pulse.radius, pulse.staysMs);
      tally.pulses += 1;
    }
    // The bullets have flown for this step, so it slows them from the next.
    if (stepPulse(back.still, pressed, stillness)) tally.stills += 1;
    if (stepAegis(back.aegis, pressed, up ? aegis : null)) {
      if (aegis?.dome) raiseWard(world, 'dome', aegis.dome.radius, aegis.upMs);
      tally.aegisRaised += 1;
    }
  }
  if (up) stepShields(world, stats);
  if (up) grindBullets(world, stats);
  guardGear(world, up, stats);
  stepGuard(world, up, stats);
}

type AbilityKind =
  | ('pulse' | 'vent' | 'aegis' | 'stillness' | 'rush' | 'exchange')
  // Those of gearAbility.ts.
  | ('rack' | 'bank' | 'drones' | 'lift');

/** What Q does now, and how ready it is, for the HUD. */
export interface AbilityState {
  /** The slot of the part that does it. */
  readonly slot: GearSlot;
  readonly kind: AbilityKind;
  /** How far it has recharged, from 0 to 1: at 1 a press works in the next step. */
  readonly charge: number;
  /** Whether it is at work now, as a raised aegis is, or a stillness that slows bullets. */
  readonly active: boolean;
  /** Whether Q has nothing to do with it: it only shows how full something is. */
  readonly passive?: boolean;
}

/** Every ability Q uses, one for each back part that has one, and what a rack or a bank holds: none with none, an offline one, or plain jets. */
export const abilitiesOf = (player: Player, stats: MechStats): AbilityState[] =>
  GEAR_SLOTS.flatMap((slot) => {
    const state =
      abilityOf(player.backs[slot], stats.backs[slot]) ??
      exchangeState(player.strange.exchanges[slot], stats.backs[slot].exchange) ??
      gearAbility(player, slot, stats);
    return state ? [{ slot, ...state }] : [];
  });

/** The same for a part that changes places with an enemy: see exchange.ts. */
function exchangeState(
  pulse: Pulse,
  exchange: ExchangeSettings | null,
): Omit<AbilityState, 'slot'> | null {
  return exchange && { kind: 'exchange', charge: pulseCharge(pulse, exchange), active: false };
}

/** The ability of one back part, or null without one. */
function abilityOf(back: Back, stats: BackStats): Omit<AbilityState, 'slot'> | null {
  const { pulse, vent, aegis, stillness, rush } = stats;
  if (rush) return { kind: 'rush', charge: pulseCharge(back.rush, rush), active: false };
  if (pulse) return { kind: 'pulse', charge: pulseCharge(back.pulse, pulse), active: false };
  if (vent) return { kind: 'vent', charge: pulseCharge(back.vent, vent), active: false };
  if (stillness) {
    const { still } = back;
    const active = isStill(still, stillness);
    return { kind: 'stillness', charge: pulseCharge(still, stillness), active };
  }
  if (!aegis) return null;
  const active = back.aegis.up !== null;
  return { kind: 'aegis', charge: active ? 0 : aegisCharge(back.aegis, aegis), active };
}
