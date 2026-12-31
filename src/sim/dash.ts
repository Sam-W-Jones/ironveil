import type { LandSettings } from './dashLand';
import type { RamSettings } from './dashRam';
import type { FireSettings } from './fires';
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
  /** The least pause between the end of one dash and the start of the next, however many charges are left. */
  readonly gapMs: number;
  /** The share of the recharge that a charge won back takes, as by a spring or a ram. It is back at once when left out. */
  readonly backShare?: number;
  /** How long a press made before the dash is ready is kept. */
  readonly bufferMs: number;
  /** Whether it goes through cover and ends clear of it. It does not when left out. */
  readonly slips?: boolean;
  /** What it does where it ends, and to what it goes through: see dashLand.ts and dashRam.ts. */
  readonly land?: LandSettings;
  readonly ram?: RamSettings;
  /** What it leaves behind: see fires.ts and decoys.ts. */
  readonly leaves?:
    | (FireSettings & { readonly what: 'fire' })
    | { readonly what: 'decoy'; readonly ms: number }
    | { readonly what: 'smoke'; readonly radius: number; readonly ms: number };
  /** How many times it springs off what it meets: see dashSpring.ts. None when left out. */
  readonly springs?: number;
  /** Whether each second one goes back to where the first began: see fold.ts. */
  readonly folds?: boolean;
  /** It goes to where you aim, between these lengths, over cover: see dashSchemas.ts. */
  readonly aimed?: { readonly least: number };
  /** Holding it as it ends carries it on, on heat: see skate.ts. */
  readonly skate?: { readonly heatPerSecond: number; readonly speedShare: number };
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
  /** How many of those the dash has won back, so that they come sooner. */
  won: number;
  /** Steps since the charge now coming back began to: 0 in the step it does, and while none is. */
  recharge: number;
  /** How many times it has sprung off something since the last press. */
  sprung: number;
  /** The ids of the enemies the last dash has rammed, so it hurts each once. */
  readonly struck: number[];
  /** Whether the dash is being carried on past its end by a skate: see skate.ts. */
  skating: boolean;
}

export function createDash(): Dash {
  return {
    ...{ age: null, dirX: 0, dirY: 0, reach: null, waiting: null },
    ...{ spent: 0, won: 0, recharge: 0, sprung: 0, struck: [], skating: false },
  };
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
  // One dash straight after another still lets the first finish, though it has cost nothing.
  const over = stepsIn(settings.durationMs) + stepsIn(settings.gapMs);
  if (dash.age !== null && dash.age < over) return false;
  dash.waiting = null;
  dash.age = 0;
  dash.spent += 1;
  dash.sprung = 0;
  return true;
}

/** Gives back so many charges at once. */
export function giveCharge(dash: Dash, charges: number): void {
  dash.spent = Math.max(0, dash.spent - charges);
  dash.won = Math.min(dash.won, dash.spent);
  if (dash.spent === 0) dash.recharge = 0;
}

/**
 * Gives back so many charges for what a dash has met. With a `backShare` they
 * take that much of the recharge, or a wall to spring off, or a body to stay in,
 * would keep you untouchable for ever.
 */
export function winCharge(dash: Dash, charges: number, { backShare }: DashSettings): void {
  if (backShare === undefined) giveCharge(dash, charges);
  else dash.won = Math.min(dash.spent, dash.won + charges);
}

/** Brings charges back, one at a time. */
function rechargeDash(dash: Dash, settings: DashSettings): void {
  if (dash.spent === 0) return;
  dash.recharge += 1;
  if (dash.recharge < rechargeSteps(dash, settings)) return;
  dash.spent -= 1;
  dash.won = Math.max(0, dash.won - 1);
  dash.recharge = 0;
}

/** How many steps the charge now coming back takes in all. */
const rechargeSteps = ({ won }: Dash, { cooldownMs, backShare = 1 }: DashSettings): number =>
  stepsIn(cooldownMs) * (won > 0 ? backShare : 1);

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

/** Whether the dash under way ends in the current step. */
export function isDashEnding({ age }: Dash, { durationMs }: DashSettings): boolean {
  const steps = stepsIn(durationMs);
  return age !== null && age < steps && age + 1 >= steps;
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
  const cooldown = rechargeSteps(dash, settings);
  if (dash.spent === 0 || cooldown <= 0) return 1;
  return Math.min(1, (dash.recharge + 1) / cooldown);
}
