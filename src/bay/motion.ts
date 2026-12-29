import type { Tuning } from '../config/tuning';
import type { Refit } from '../sim/refit';
import { stepsIn } from '../sim/time';

/** Eases a share from 0 to 1: slow at both ends. */
export const ease = (share: number): number => share * share * (3 - 2 * share);

/**
 * How far open the bay is, from 0 to 1, `alpha` of the way through the last
 * step. It opens and closes evenly over the zoom time, counted in the
 * simulation's steps. Left before it was fully open, it closes from however
 * far it had got, without a jump.
 */
export function openShare(refit: Refit, settings: Tuning['refit'], alpha: number): number {
  const steps = stepsIn(settings.zoomMs);
  if (steps <= 0) return refit.closing === null ? 1 : 0;
  const { age, closing } = refit;
  const openedFor = closing === null ? age + alpha : age - closing;
  const opened = Math.min(1, openedFor / steps);
  return closing === null ? opened : Math.max(0, opened - (closing + alpha) / steps);
}
