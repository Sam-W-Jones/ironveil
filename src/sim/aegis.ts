import { stepsIn } from './time';

/**
 * The aegis (plan, Phase 4: a back part): Q raises a shield all round the
 * mech. It takes the next hit whole, whatever the hit's damage, or falls by
 * itself after a while, and then it must recharge.
 */
export interface AegisSettings {
  /** How long it stays up with nothing hitting it. */
  readonly upMs: number;
  /** How long nothing can hit the mech after it has taken a hit, so the rest of a burst does no harm. */
  readonly graceMs: number;
  /** From the shield going down to the earliest next one. */
  readonly cooldownMs: number;
  /** What the hit it takes does to the enemies near: see riposte.ts. */
  readonly riposte?: { readonly radius: number; readonly damage: number };
  /** It stands where it was raised, this wide: see wards.ts. */
  readonly dome?: { readonly radius: number };
  /** What the hit it takes sends at whoever fired it: see riposte.ts. */
  readonly reprisal?: { readonly patternId: string; readonly count: number };
}

/** The shield's timing, counted in whole steps like the dash's. */
export interface Aegis {
  /** Steps since it was raised: 0 in the step it is. Null while it is down. */
  up: number | null;
  /** Steps since it last went down: 0 in the step it does. Null before the first time, and while it is up. */
  down: number | null;
  /** Whether a hit took it down the last time, rather than its time running out. */
  broken: boolean;
}

export function createAegis(): Aegis {
  return { up: null, down: null, broken: false };
}

/**
 * Starts a step for the shield: ages it, lets it fall when its time is up,
 * then raises it if Q was pressed and it has recharged. A mech without a
 * working one (null) loses it at once. Returns whether it goes up this step.
 */
export function stepAegis(aegis: Aegis, pressed: boolean, settings: AegisSettings | null): boolean {
  if (aegis.down !== null) aegis.down += 1;
  if (aegis.up !== null) {
    aegis.up += 1;
    if (!settings || aegis.up >= stepsIn(settings.upMs)) lower(aegis, false);
    return false;
  }
  if (!pressed || !settings) return false;
  if (aegis.down !== null && aegis.down < stepsIn(settings.cooldownMs)) return false;
  aegis.up = 0;
  aegis.down = null;
  return true;
}

/** Lets the shield take a hit, if it is up. Returns whether it did, and so whether the mech was spared. */
export function takeOnAegis(aegis: Aegis): boolean {
  if (aegis.up === null) return false;
  lower(aegis, true);
  return true;
}

/** Whether the shield has just taken a hit, and still keeps the mech from the next. */
export function isAegisGrace(aegis: Aegis, settings: AegisSettings | null): boolean {
  if (!settings || !aegis.broken || aegis.down === null) return false;
  return aegis.down < stepsIn(settings.graceMs);
}

/** How far it has recharged, from 0 to 1, as pulseCharge. While it is up it is 1. */
export function aegisCharge(aegis: Aegis, settings: AegisSettings): number {
  const cooldown = stepsIn(settings.cooldownMs);
  if (aegis.down === null || cooldown <= 0) return 1;
  return Math.min(1, (aegis.down + 1) / cooldown);
}

function lower(aegis: Aegis, broken: boolean): void {
  aegis.up = null;
  aegis.down = 0;
  aegis.broken = broken;
}
