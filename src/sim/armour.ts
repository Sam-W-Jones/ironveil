import { stepsIn } from './time';

/** The armour's numbers: the core's pips (see build.ts), and the rest from tuning.ts. */
export interface ArmourSettings {
  /** Hits the mech can take. Losing the last one puts it down. */
  readonly pips: number;
  /** How long the mech cannot be hit after a hit, counted from the hit. */
  readonly hitInvulnMs: number;
  /** How long the room waits after the last pip goes before it resets. */
  readonly resetDelayMs: number;
}

/**
 * The mech's armour (handover): a few pips. A hit takes as many as the
 * bullet's damage and leaves the mech unhittable for a moment. Losing the
 * last one puts the mech down, and after a short pause the room resets.
 * Times count in whole steps, like the dash's.
 *
 * The armour counts pips lost rather than pips left, so changing the pip
 * count in the debug panel, or fitting another core, takes effect at once.
 */
export interface Armour {
  /** Pips lost since the room last reset. */
  lost: number;
  /** Steps since the last hit: 0 in the step it lands. Null before the first. */
  sinceHit: number | null;
  /** Steps since the last pip went: 0 in the step it does. Null while the mech is up. */
  downFor: number | null;
}

export function createArmour(): Armour {
  return { lost: 0, sinceHit: null, downFor: null };
}

/** Ages the armour's clocks. Call at the start of each step. */
export function stepArmour(armour: Armour): void {
  if (armour.sinceHit !== null) armour.sinceHit += 1;
  if (armour.downFor !== null) armour.downFor += 1;
}

/** Takes a hit that removes `damage` pips. Taking the last puts the mech down. */
export function takeHit(armour: Armour, damage: number, settings: ArmourSettings): void {
  armour.lost += damage;
  armour.sinceHit = 0;
  if (armour.lost >= settings.pips) armour.downFor = 0;
}

/** How many pips are left, from 0 to the full count. */
export function pipsLeft(armour: Armour, settings: ArmourSettings): number {
  return Math.max(0, settings.pips - armour.lost);
}

/** Whether the mech has lost its last pip and is waiting for the room to reset. */
export function isDown(armour: Armour): boolean {
  return armour.downFor !== null;
}

/**
 * Whether the armour keeps bullets off the mech in the current step: for
 * `hitInvulnMs` from a hit, counted from the step it lands, and while down.
 */
export function isArmourInvulnerable(armour: Armour, settings: ArmourSettings): boolean {
  if (isDown(armour)) return true;
  return armour.sinceHit !== null && armour.sinceHit < stepsIn(settings.hitInvulnMs);
}

/** Whether the mech has been down for `resetDelayMs`, so the room should reset. */
export function isResetDue(armour: Armour, settings: ArmourSettings): boolean {
  return armour.downFor !== null && armour.downFor >= stepsIn(settings.resetDelayMs);
}
