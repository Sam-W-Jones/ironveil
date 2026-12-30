import type { Pulse } from './pulse';
import { stepsIn } from './time';

/**
 * Stillness (plan, Phase 5: a back part): Q slows every enemy bullet and
 * shell in the room, those fired meanwhile too, and then lets them pick up
 * speed again. A slowed bullet still goes everywhere it would have gone.
 * Its timing is a Pulse's, and it recharges as one does.
 */
export interface StillnessSettings {
  /** The share of their speed bullets keep. */
  readonly slowShare: number;
  /** How long they stay that slow... */
  readonly slowMs: number;
  /** ...and how long they then take to be back at full speed. */
  readonly easeMs: number;
  /** From one use to the earliest next one. */
  readonly cooldownMs: number;
}

/**
 * The share of their speed enemy bullets and shells move at in the coming
 * step: 1 unless a stillness is at work.
 */
export function enemyPace({ age }: Pulse, settings: StillnessSettings | null): number {
  if (age === null || !settings) return 1;
  const { slowShare } = settings;
  const past = age - stepsIn(settings.slowMs);
  if (past < 0) return slowShare;
  const ease = stepsIn(settings.easeMs);
  return past < ease ? slowShare + ((1 - slowShare) * past) / ease : 1;
}

/** Whether bullets are slowed all the way now, before they begin to pick up speed. */
export const isStill = ({ age }: Pulse, { slowMs }: StillnessSettings): boolean =>
  age !== null && age < stepsIn(slowMs);
