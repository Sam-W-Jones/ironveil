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
  /** The time from the start of one dash to the earliest start of the next. */
  readonly cooldownMs: number;
  /** How long a press made before the dash is ready is kept. */
  readonly bufferMs: number;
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
  /** Steps a press has waited for the dash to be ready, or null if none is waiting. */
  waiting: number | null;
}

export function createDash(): Dash {
  return { age: null, dirX: 0, dirY: 0, waiting: null };
}

/**
 * Starts a step for the dash: ages the last dash and any waiting press, and
 * takes a new press. A press waits up to `bufferMs` for the dash to be
 * ready. Returns true if a dash begins this step; the caller then sets its
 * direction.
 */
export function startDashStep(dash: Dash, pressed: boolean, settings: DashSettings): boolean {
  if (dash.age !== null) dash.age += 1;
  if (dash.waiting !== null) dash.waiting += 1;
  if (pressed) dash.waiting = 0;
  if (dash.waiting === null) return false;
  if (dash.waiting > stepsIn(settings.bufferMs)) {
    dash.waiting = null;
    return false;
  }
  if (dash.age !== null && dash.age < stepsIn(settings.cooldownMs)) return false;
  dash.waiting = null;
  dash.age = 0;
  return true;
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
export function dashStepDistance(settings: DashSettings): number {
  return settings.distance / stepsIn(settings.durationMs);
}

/**
 * Whether the current step falls inside the dash's invulnerability, which
 * covers every step that begins less than `invulnMs` after the dash began.
 */
export function isDashInvulnerable(dash: Dash, settings: DashSettings): boolean {
  return dash.age !== null && dash.age < stepsIn(settings.invulnMs);
}

/**
 * How far the dash has recharged, from 0 just after a dash begins to 1 when
 * a press would dash in the next step.
 */
export function dashCharge(dash: Dash, settings: DashSettings): number {
  const cooldown = stepsIn(settings.cooldownMs);
  if (dash.age === null || cooldown <= 0) return 1;
  return Math.min(1, (dash.age + 1) / cooldown);
}
