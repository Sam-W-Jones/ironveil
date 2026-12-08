import { stepsIn, STEPS_PER_SECOND } from './time';

/**
 * The heat's numbers: the core's capacity and cooling (see build.ts), and
 * the overheat lockout from tuning.ts. Each arm adds its own heat per shot.
 */
export interface HeatSettings {
  /** The heat at which the gun overheats and locks. */
  readonly capacity: number;
  /** How fast heat falls once it starts cooling, per second. */
  readonly coolRate: number;
  /** The pause after the last shot before heat starts cooling. */
  readonly coolDelayMs: number;
  /** How long an overheat locks the gun. The heat drains to zero over this time. */
  readonly lockoutMs: number;
}

/**
 * The gun's heat, which takes the place of ammunition (handover). Each shot
 * adds heat, and after a pause in firing it cools at a steady rate. Reaching
 * the capacity overheats the gun: it stays locked for the lockout while the
 * heat drains to zero. Only the gun locks; the mech still moves and dashes.
 * Times count in whole steps, like the dash's, so they never drift.
 */
export interface Heat {
  /** From 0 to the capacity. */
  value: number;
  /** Steps since the last shot: 0 in the step it fires. Null before the first. */
  sinceShot: number | null;
  /** Steps since the gun overheated: 0 in the step it does. Null when it is not locked. */
  lockAge: number | null;
}

export function createHeat(): Heat {
  return { value: 0, sinceShot: null, lockAge: null };
}

/**
 * Starts a step for the heat, before any shot in it: ages its clocks, then
 * drains the heat during a lockout, ending the lockout when its time is up,
 * or cools it once the pause since the last shot reaches `coolDelayMs`.
 */
export function stepHeat(heat: Heat, settings: HeatSettings): void {
  if (heat.sinceShot !== null) heat.sinceShot += 1;
  if (heat.lockAge !== null) {
    heat.lockAge += 1;
    const lockout = stepsIn(settings.lockoutMs);
    if (heat.lockAge >= lockout) {
      heat.lockAge = null;
      heat.value = 0;
    } else {
      heat.value = settings.capacity * (1 - heat.lockAge / lockout);
    }
    return;
  }
  if (heat.sinceShot === null || heat.sinceShot >= stepsIn(settings.coolDelayMs)) {
    heat.value = Math.max(0, heat.value - settings.coolRate / STEPS_PER_SECOND);
  }
}

/** Adds one shot's heat. A shot that reaches the capacity overheats the gun. */
export function addShotHeat(heat: Heat, perShot: number, settings: HeatSettings): void {
  heat.sinceShot = 0;
  heat.value += perShot;
  if (heat.value >= settings.capacity) {
    heat.value = settings.capacity;
    heat.lockAge = 0;
  }
}

/** Whether the gun is locked by an overheat. */
export function isOverheated(heat: Heat): boolean {
  return heat.lockAge !== null;
}

/** How full of heat the gun is, from 0 to 1. */
export function heatShare(heat: Heat, settings: HeatSettings): number {
  return Math.min(1, heat.value / settings.capacity);
}
