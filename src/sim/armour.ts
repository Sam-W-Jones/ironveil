import { noneOffline, SLOT_NAMES, type Build, type SlotName } from './build';
import type { Rng } from './rng';
import { stepsIn } from './time';

/** The armour's numbers: the core's pips (see build.ts), and the rest from tuning.ts. */
export interface ArmourSettings {
  /** Hits the mech takes before its parts start going offline. */
  readonly pips: number;
  /** How long the mech cannot be hit after a hit, counted from the hit. */
  readonly hitInvulnMs: number;
  /** How long the room waits after the mech goes down before it resets. */
  readonly resetDelayMs: number;
}

/**
 * The mech's armour (handover), with its parts as health (plan, Phase 2): a
 * few pips go first, then the parts. Each hit leaves the mech unhittable for
 * a moment. While pips are left, a hit takes as many as its damage. Once
 * they are gone, each hit knocks one working part offline, and once every
 * part is offline the next hit puts the mech down. After a short pause the
 * room resets. Times count in whole steps, like the dash's.
 *
 * A burn, from a core that pays for its heat in armour, takes one pip or one
 * part in the same order, down to the last. It protects from nothing after.
 *
 * The armour counts pips lost rather than pips left, so changing the pip
 * count in the debug panel, or fitting another core, takes effect at once.
 */
export interface Armour {
  /** Pips lost since the room last reset. */
  lost: number;
  /** Which slots' parts are offline. */
  readonly offline: Record<SlotName, boolean>;
  /** The slot whose part the last hit or burn knocked offline: null if it took pips, or before any. */
  lastLost: SlotName | null;
  /** Steps since the last hit: 0 in the step it lands. Null before the first. */
  sinceHit: number | null;
  /** The same for the last burn. */
  sinceBurn: number | null;
  /** Steps since the mech went down: 0 in the step it does. Null while it is up. */
  downFor: number | null;
}

export function createArmour(): Armour {
  return {
    lost: 0,
    offline: noneOffline(),
    lastLost: null,
    sinceHit: null,
    sinceBurn: null,
    downFor: null,
  };
}

/** Ages the armour's clocks. Call at the start of each step. */
export function stepArmour(armour: Armour): void {
  if (armour.sinceHit !== null) armour.sinceHit += 1;
  if (armour.sinceBurn !== null) armour.sinceBurn += 1;
  if (armour.downFor !== null) armour.downFor += 1;
}

/**
 * Takes a hit. While pips are left it takes `damage` of them, and none of
 * the damage reaches the parts. Otherwise it knocks a part of `build`
 * offline (see partToLose), or puts the mech down if none is working.
 */
export function takeHit(
  armour: Armour,
  damage: number,
  settings: ArmourSettings,
  build: Build,
  rng: Rng,
): void {
  armour.sinceHit = 0;
  loseArmour(armour, damage, settings, build, rng);
}

/**
 * Takes a burn: one pip, or with none left one working part, or with none
 * working the mech goes down. So at the last pip nothing changes: heat goes on
 * costing armour, and it can kill you. It leaves you as easy to hit as you
 * were, or running hot would be a way to dodge.
 */
export function takeBurn(armour: Armour, settings: ArmourSettings, build: Build, rng: Rng): void {
  armour.sinceBurn = 0;
  loseArmour(armour, 1, settings, build, rng);
}

/** What a hit or a burn costs, in the order both take it. */
function loseArmour(
  armour: Armour,
  damage: number,
  settings: ArmourSettings,
  build: Build,
  rng: Rng,
): void {
  armour.lastLost = null;
  if (pipsLeft(armour, settings) > 0) {
    armour.lost += damage;
    return;
  }
  const slot = partToLose(armour, build, rng);
  if (slot === null) {
    armour.downFor = 0;
    return;
  }
  armour.offline[slot] = true;
  armour.lastLost = slot;
}

/**
 * The part a hit takes next (plan, Phase 2, decision 3): one picked evenly
 * by `rng` from the working parts but the core, or the core once it is the
 * last. Null when no part is working. It draws from `rng` only when there
 * is a choice to make.
 */
export function partToLose(armour: Armour, build: Build, rng: Rng): SlotName | null {
  const working = SLOT_NAMES.filter(
    (slot) => slot !== 'core' && build[slot] !== null && !armour.offline[slot],
  );
  if (working.length > 1) return working[rng.int(0, working.length - 1)];
  if (working.length === 1) return working[0];
  return armour.offline.core ? null : 'core';
}

/** Brings every pip and part back, as the debug panel's repair button does. A mech that is down stays down. */
export function repairAll(armour: Armour): void {
  armour.lost = 0;
  Object.assign(armour.offline, noneOffline());
  armour.lastLost = null;
}

/**
 * Mends up to `count` of the pips lost, as clearing a room does, never past
 * the full count. It never repairs a part, and a mech that is down stays down.
 */
export function mendPips(armour: Armour, count: number, settings: ArmourSettings): void {
  if (isDown(armour)) return;
  // A hit can take more than was left, and another core can hold fewer, so
  // the count lost may be past the full one. That is not owed first.
  armour.lost = Math.max(0, Math.min(armour.lost, settings.pips) - count);
}

/** The slots whose parts are offline, in slot order. */
export function offlineSlots(armour: Armour): SlotName[] {
  return SLOT_NAMES.filter((slot) => armour.offline[slot]);
}

/** How many pips are left, from 0 to the full count. */
export function pipsLeft(armour: Armour, settings: ArmourSettings): number {
  return Math.max(0, settings.pips - armour.lost);
}

/** Whether the mech has gone down and is waiting for the room to reset. */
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
