import { aegisCharge, stepAegis } from './aegis';
import type { MechStats } from './build';
import type { Player } from './player';
import { clearBullets, pulseCharge, stepPulse } from './pulse';
import { stepShields } from './shield';
import { isStill } from './stillness';
import { cutBullets, isSweeping, strikeArc } from './sweep';
import { stepVent } from './vent';
import { ARM_SLOTS } from './weapon';
import type { World } from './world';

/**
 * What the mech does besides shooting: its blades, its shields and Q's
 * abilities, in the two places of a step where they belong. `ability` is
 * whether Q was pressed. A mech that is down does none of it, but its
 * recharges go on.
 */

/**
 * What hurts enemies up close: blades and the vent. It runs before your
 * bullets hit, so whatever dies of either is counted and pays out together.
 */
export function strike(world: World, ability: boolean, up: boolean, stats: MechStats): void {
  const { player, enemies, arena, tally, tuning } = world;
  for (const slot of ARM_SLOTS) {
    const settings = stats.guns[slot]?.sweep;
    const { sweep } = player.weapon.guns[slot];
    if (!up || !settings || !isSweeping(sweep, settings)) continue;
    const { x, y } = player;
    const arc = { x, y, reach: settings.radius, heading: sweep.angle, half: settings.half };
    const { damage, cuts } = settings;
    tally.enemyHits += strikeArc(enemies, arc, damage, sweep.struck, arena, tuning.enemies);
    if (cuts) tally.cuts += cutBullets(world.enemyBullets, arc);
  }
  tally.enemyHits += stepVent(world, ability && up, stats);
}

/**
 * What keeps bullets off the mech. It runs last before the hits, so it stops
 * even the bullets fired this step.
 */
export function guard(world: World, ability: boolean, up: boolean, stats: MechStats): void {
  const { player, tally } = world;
  const pressed = ability && up;
  if (stepPulse(player.pulse, pressed, stats.pulse) && stats.pulse) {
    clearBullets(world.enemyBullets, player.x, player.y, stats.pulse.radius);
    tally.pulses += 1;
  }
  // The bullets have flown for this step, so it slows them from the next.
  if (stepPulse(player.still, pressed, stats.stillness)) tally.stills += 1;
  if (stepAegis(player.aegis, pressed, up ? stats.aegis : null)) tally.aegisRaised += 1;
  if (up) stepShields(world, stats);
}

/** What Q does now, and how ready it is, for the HUD. */
export interface AbilityState {
  readonly kind: 'pulse' | 'vent' | 'aegis' | 'stillness';
  /** How far it has recharged, from 0 to 1: at 1 a press works in the next step. */
  readonly charge: number;
  /** Whether it is at work now, as a raised aegis is, or a stillness that slows bullets. */
  readonly active: boolean;
}

/** The ability of the back part, or null when Q does nothing: with none, an offline one, or jets. */
export function abilityOf(player: Player, stats: MechStats): AbilityState | null {
  const { pulse, vent, aegis, stillness } = stats;
  if (pulse) return { kind: 'pulse', charge: pulseCharge(player.pulse, pulse), active: false };
  if (vent) return { kind: 'vent', charge: pulseCharge(player.vent, vent), active: false };
  if (stillness) {
    const { still } = player;
    const active = isStill(still, stillness);
    return { kind: 'stillness', charge: pulseCharge(still, stillness), active };
  }
  if (!aegis) return null;
  const active = player.aegis.up !== null;
  return { kind: 'aegis', charge: active ? 0 : aegisCharge(player.aegis, aegis), active };
}
