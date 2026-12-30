import { stepsIn } from './time';

/**
 * The dash's numbers: the legs' own (see build.ts), and the press buffer
 * from tuning.ts. Times are in ms and the distance in pixels.
 */
export interface DashSettings {
  /** How far a dash goes, unless a wall or cover is in the way. */
  readonly distance: number;
  /** How long a dash takes. The movement keys do nothing until it ends. */
  readonly durationMs: number;
  /** How long the mech cannot be hit, counted from the start of the dash. */
  readonly invulnMs: number;
  /** The time from the start of one dash to the earliest start of the next, or one charge's recharge. */
  readonly cooldownMs: number;
  /** How many dashes can be held ready. */
  readonly charges: number;
  /** The least pause between the end of one dash and the start of the next, when a charge was left. */
  readonly gapMs: number;
  /** How long a press made before the dash is ready is kept. */
  readonly bufferMs: number;
  /** Whether it goes through cover and ends clear of it. It does not when left out. */
  readonly slips?: boolean;
}

/**
 * The dash's timing. Times are counted in whole steps, so its windows never
 * drift: a 200 ms window is always exactly 12 steps.
 */
export interface Dash {
  /**
   * Steps since the last dash began: 0 during the step it begins in, 1 in
   * the next, and so on. Null before the first dash.
   */
  age: number | null;
  /** The last dash's direction, as a vector of length 1. */
  dirX: number;
  dirY: number;
  /** How far the last dash goes in all, for one that slips through cover. Null for any other, which goes its settings' distance. */
  reach: number | null;
  /** Steps a press has waited for the dash to be ready, or null if none is waiting. */
  waiting: number | null;
  /** Charges used and not yet back. */
  spent: number;
  /** Steps since the charge now coming back began to: 0 in the step it does, and while none is. */
  recharge: number;
}

export function createDash(): Dash {
  return { age: null, dirX: 0, dirY: 0, reach: null, waiting: null, spent: 0, recharge: 0 };
}

/**
 * Starts a step for the dash: ages the last dash and any waiting press,
 * brings charges back, one at a time, and takes a new press. A press waits
 * up to `bufferMs` for the dash to be ready. Returns true if a dash begins
 * this step; the caller then sets its direction, and its reach if it slips.
 */
export function startDashStep(dash: Dash, pressed: boolean, settings: DashSettings): boolean {
  if (dash.age !== null) dash.age += 1;
  if (dash.waiting !== null) dash.waiting += 1;
  rechargeDash(dash, settings);
  if (pressed) dash.waiting = 0;
  if (dash.waiting === null) return false;
  if (dash.waiting > stepsIn(settings.bufferMs)) {
    dash.waiting = null;
    return false;
  }
  if (dash.spent >= settings.charges) return false;
  // One charge used straight after another still lets the first dash finish.
  const over = stepsIn(settings.durationMs) + stepsIn(settings.gapMs);
  if (dash.spent > 0 && dash.age !== null && dash.age < over) return false;
  dash.waiting = null;
  dash.age = 0;
  dash.spent += 1;
  return true;
}

/** Brings charges back, one at a time. */
function rechargeDash(dash: Dash, { cooldownMs }: DashSettings): void {
  if (dash.spent === 0) return;
  dash.recharge += 1;
  if (dash.recharge < stepsIn(cooldownMs)) return;
  dash.spent -= 1;
  dash.recharge = 0;
}

/** How many dashes are ready now. */
export function dashesLeft(dash: Dash, settings: DashSettings): number {
  return Math.max(0, settings.charges - dash.spent);
}

/**
 * How much of the current step the dash takes up, from 0 to 1. It is 1 for
 * every step of a dash but the last, which may be only part of a step, and 0
 * when no dash is under way.
 */
export function dashShare(dash: Dash, settings: DashSettings): number {
  if (dash.age === null) return 0;
  return Math.min(1, Math.max(0, stepsIn(settings.durationMs) - dash.age));
}

/** How far the dash moves in one whole step. Call only while dashShare is above 0. */
export function dashStepDistance(dash: Dash, settings: DashSettings): number {
  return (dash.reach ?? settings.distance) / stepsIn(settings.durationMs);
}

/**
 * Whether the current step falls inside the dash's invulnerability, which
 * covers every step that begins less than `invulnMs` after the dash began.
 */
export function isDashInvulnerable(dash: Dash, settings: DashSettings): boolean {
  return dash.age !== null && dash.age < stepsIn(settings.invulnMs);
}

/**
 * How far the dash has recharged, from 0 just after the last charge goes to
 * 1 when one will be ready in the next step. It is 1 while any is left:
 * `nextCharge` shows the rest coming back.
 */
export function dashCharge(dash: Dash, settings: DashSettings): number {
  return dashesLeft(dash, settings) > 0 ? 1 : nextCharge(dash, settings);
}

/** How far the charge now coming back has got, from 0 to 1. It is 1 when none is missing. */
export function nextCharge(dash: Dash, settings: DashSettings): number {
  const cooldown = stepsIn(settings.cooldownMs);
  if (dash.spent === 0 || cooldown <= 0) return 1;
  return Math.min(1, (dash.recharge + 1) / cooldown);
}
