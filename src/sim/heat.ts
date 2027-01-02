import { stepsIn, STEPS_PER_SECOND } from './time';

/**
 * The heat's numbers: the core's capacity and cooling (see build.ts), the
 * parts' standing heat load, and the overheat lockout from tuning.ts. Each
 * arm adds its own heat per shot.
 */
export interface HeatSettings {
  /** The heat at which the gun overheats and locks. */
  readonly capacity: number;
  /** How fast heat falls once it starts cooling, per second. */
  readonly coolRate: number;
  /** The pause after the last shot before heat starts cooling. */
  readonly coolDelayMs: number;
  /** How long an overheat locks the arms. The heat drains to the floor over this time. */
  readonly lockoutMs: number;
  /** The fitted parts' heat loads added up: the heat never falls below it. */
  readonly floor: number;
  /**
   * For a core that never overheats: reaching the capacity burns the armour
   * instead, and takes this much heat off. Left out, it locks the arms.
   */
  readonly heatPerPip?: number;
  /** The pause after the last shot at which the gun counts as rested. Left out, it never does. */
  readonly restMs?: number;
  /** How many times as fast a rested gun cools. */
  readonly restCool?: number;
  /** The share of each step the heat gets, for a core that holds the room and it: see sidePace.ts. All of it when left out. */
  readonly pace?: number;
  /** A core that fires on at the limit rather than lock (Phase 12): the heat stays at the capacity until it cools. */
  readonly holds?: boolean;
}

/**
 * The gun's heat, which takes the place of ammunition (handover). Each shot
 * adds heat, and after a pause in firing it cools at a steady rate. Reaching
 * the capacity overheats the gun: it stays locked for the lockout while the
 * heat drains to its floor. Only the gun locks; the mech still moves and
 * dashes. The floor is the parts' standing heat, which never cools away.
 * With a core that has a `heatPerPip` it never locks: reaching the capacity
 * costs armour instead, which playerHits.ts takes later in the same step.
 * Times count in whole steps, like the dash's, so they never drift.
 */
export interface Heat {
  /** From the floor to the capacity. */
  value: number;
  /** Steps since the last shot: 0 in the step it fires. Null before the first. */
  sinceShot: number | null;
  /** Steps since the gun overheated: 0 in the step it does. Null when it is not locked. */
  lockAge: number | null;
  /** Whether it has reached the capacity in this step and burns the armour for it. */
  burns: boolean;
  /** Whether it has just locked and nothing has been made of that yet: see burstOnOverheat in heatQuirks.ts. */
  locks: boolean;
}

export function createHeat(): Heat {
  return { value: 0, sinceShot: null, lockAge: null, burns: false, locks: false };
}

/**
 * Starts a step for the heat, before any shot in it: ages its clocks, then
 * drains the heat during a lockout, ending the lockout when its time is up,
 * or cools it once the pause since the last shot reaches `coolDelayMs`.
 * Either way it stops at the floor, and heat below the floor, as when a
 * hotter part has just been fitted, rises to it at once. The cooling is the
 * core's rate, and faster once the gun is rested (see restBoost).
 */
export function stepHeat(heat: Heat, settings: HeatSettings): void {
  const { capacity, floor, pace = 1 } = settings;
  // A core that never locks ends a lockout the last one left.
  if (settings.heatPerPip !== undefined) heat.lockAge = null;
  if (heat.sinceShot !== null) heat.sinceShot += pace;
  if (heat.lockAge !== null) {
    heat.lockAge += pace;
    const lockout = stepsIn(settings.lockoutMs);
    if (heat.lockAge >= lockout) {
      heat.lockAge = null;
      heat.value = floor;
    } else {
      heat.value = floor + (capacity - floor) * (1 - heat.lockAge / lockout);
    }
  } else if (heat.sinceShot === null || heat.sinceShot >= stepsIn(settings.coolDelayMs)) {
    heat.value -= (pace * settings.coolRate * restBoost(heat, settings)) / STEPS_PER_SECOND;
  }
  heat.value = Math.max(floor, heat.value);
}

/**
 * How many times faster than the core's rate the gun cools now. A gun that
 * has not fired for restMs is rested: easing off before the limit then
 * beats the lockout, which drains at a fixed pace whatever the core.
 */
function restBoost(heat: Heat, { restMs, restCool }: HeatSettings): number {
  if (restMs === undefined || restCool === undefined || heat.sinceShot === null) return 1;
  return heat.sinceShot >= stepsIn(restMs) ? restCool : 1;
}

/**
 * Adds one shot's heat. A shot that reaches the capacity overheats the gun,
 * or burns the armour: once at most in a step, however many shots there were.
 * A shot you did not ask for, as from an arm that aims itself, does not hold
 * up the cooling (`pauses` false), or its heat would never leave.
 */
export function addShotHeat(
  heat: Heat,
  perShot: number,
  settings: HeatSettings,
  pauses = true,
): void {
  if (pauses) heat.sinceShot = 0;
  heat.value += perShot;
  if (heat.value < settings.capacity) return;
  if (settings.heatPerPip !== undefined) {
    heat.value = Math.max(settings.floor, settings.capacity - settings.heatPerPip);
    heat.burns = true;
    return;
  }
  heat.value = settings.capacity;
  if (settings.holds) return;
  heat.lockAge = 0;
  heat.locks = true;
}

/** Fills the heat to its limit at once, with what follows from that. */
export function overheat(heat: Heat, settings: HeatSettings): void {
  addShotHeat(heat, Math.max(0, settings.capacity - heat.value), settings);
}

/**
 * Takes heat off at once, never past the floor. During an overheat the
 * drain moves on by as much, so the lockout ends that much sooner.
 */
export function shedHeat(heat: Heat, amount: number, settings: HeatSettings): void {
  const { capacity, floor } = settings;
  heat.value = Math.max(floor, heat.value - amount);
  if (heat.lockAge === null || amount <= 0) return;
  const lockout = stepsIn(settings.lockoutMs);
  const drained = capacity > floor ? amount / (capacity - floor) : 1;
  heat.lockAge = Math.min(lockout, heat.lockAge + Math.ceil(drained * lockout));
  if (heat.lockAge >= lockout) endLock(heat, floor);
}

/** Takes all the heat above the floor off, and ends any overheat. */
export function ventHeat(heat: Heat, settings: HeatSettings): void {
  endLock(heat, settings.floor);
}

/** How much of the room above the floor the heat fills, from 0 to 1: what a vent would let out. */
export function looseShare(heat: Heat, { capacity, floor }: HeatSettings): number {
  if (capacity <= floor) return isOverheated(heat) ? 1 : 0;
  return Math.min(1, Math.max(0, (heat.value - floor) / (capacity - floor)));
}

function endLock(heat: Heat, floor: number): void {
  heat.lockAge = null;
  heat.value = floor;
}

/** Whether the gun is locked by an overheat. */
export function isOverheated(heat: Heat): boolean {
  return heat.lockAge !== null;
}

/** Steps until an overheat lets go of the arms again: 0 when none has them. */
export const lockLeft = ({ lockAge }: Heat, { lockoutMs, pace = 1 }: HeatSettings): number =>
  lockAge === null ? 0 : Math.max(0, stepsIn(lockoutMs) - lockAge) / Math.max(0.01, pace);

/** How full of heat the gun is, from 0 to 1. */
export function heatShare(heat: Heat, settings: HeatSettings): number {
  return Math.min(1, heat.value / settings.capacity);
}

/** How much of the capacity the floor fills, from 0 to 1: the share the heat never cools below. */
export function floorShare(settings: HeatSettings): number {
  return Math.min(1, settings.floor / settings.capacity);
}
