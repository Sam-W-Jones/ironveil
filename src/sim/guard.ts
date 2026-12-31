import type { Tuning } from '../config/tuning';
import { stepsIn } from './time';
import type { MechStats } from './build';
import type { World } from './world';

/**
 * Guard (plan, Phase 12): armour that only melee arms give, over your pips, in
 * segments. Each takes one hit whole, whatever it would have cost. A fight
 * begins with one for each melee arm that works, hits with them make more, and
 * with nothing hit for a while they go again.
 */
export interface GuardSettings {
  /** How many melee arms work. */
  readonly arms: number;
  /** The most segments they can hold. */
  readonly most: number;
  readonly rules: Tuning['guard'];
}

export interface Guard {
  segments: number;
  /** How much of the next one is there, from 0 to just under 1. */
  part: number;
  /** Steps since a melee hit last landed, or since the fight began. */
  idle: number;
  /** Steps since a hit broke one: 0 in the step it did. Null before the first. */
  sinceBroken: number | null;
  /** The same for the last one that came. */
  sinceGained: number | null;
  /** Whether the sandbox, which has no fights, has given its first. */
  begun: boolean;
}

export const createGuard = (): Guard => ({
  segments: 0,
  part: 0,
  idle: 0,
  sinceBroken: null,
  sinceGained: null,
  begun: false,
});

/** Whole steps since it began to go, or 0 or less while it holds. */
const overdue = ({ idle }: Guard, { rules }: GuardSettings): number =>
  idle - Math.ceil(stepsIn(rules.idleMs));

const drainSteps = ({ rules }: GuardSettings): number =>
  Math.max(1, Math.round(stepsIn(rules.drainMs)));

/** Whether a fight begins in this step: its doors have been locked for a moment. */
const fightBegins = ({ run, player }: World): boolean =>
  run ? run.phase === 'fighting' && run.phaseAge === 0 : !player.guard.begun;

/** Runs the guard for one step, before the step's hits. A mech that is down has none. */
export function stepGuard(world: World, up: boolean, { guard: settings }: MechStats): void {
  const { guard } = world.player;
  const { arms, most } = settings;
  if (guard.sinceBroken !== null) guard.sinceBroken += 1;
  if (guard.sinceGained !== null) guard.sinceGained += 1;
  guard.idle += 1;
  if (fightBegins(world)) {
    guard.begun = true;
    if (guard.segments < arms) guard.sinceGained = 0;
    guard.segments = Math.max(guard.segments, arms);
    guard.idle = 0;
  }
  const over = overdue(guard, settings);
  if (over > 0) {
    guard.part = 0;
    if (over % drainSteps(settings) === 0) guard.segments -= 1;
  }
  const limit = up ? most : 0;
  if (guard.segments >= limit) guard.part = 0;
  guard.segments = Math.max(0, Math.min(limit, guard.segments));
}

/** Melee hits have landed: `share` of a segment comes. */
export function gainGuard(world: World, share: number, { guard: settings }: MechStats): void {
  const { guard } = world.player;
  guard.idle = 0;
  if (guard.segments >= settings.most) return;
  // A hair more, so that three thirds are a whole.
  guard.part += share + 1e-9;
  while (guard.part >= 1 && guard.segments < settings.most) {
    guard.part -= 1;
    guard.segments += 1;
    guard.sinceGained = 0;
    world.tally.guardGained += 1;
  }
  if (guard.segments >= settings.most) guard.part = 0;
}

/** Lets the guard take a hit. Returns whether it did. */
export function takeOnGuard(guard: Guard): boolean {
  if (guard.segments < 1) return false;
  guard.segments -= 1;
  guard.sinceBroken = 0;
  return true;
}

/** Whether a segment has just broken, and still keeps the mech from the next hit. */
export const isGuardGrace = (guard: Guard, settings: GuardSettings | undefined): boolean =>
  settings !== undefined &&
  guard.sinceBroken !== null &&
  guard.sinceBroken < stepsIn(settings.rules.graceMs);

/** How much of the last segment is left while they drain: 1 while they do not. */
export function drainShare(guard: Guard, settings: GuardSettings): number {
  const over = overdue(guard, settings);
  const steps = drainSteps(settings);
  return over > 0 ? 1 - (over % steps) / steps : 1;
}
