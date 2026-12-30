import type { Tuning } from '../config/tuning';
import { stepsIn } from '../sim/time';

/**
 * How strongly a phantom bullet shows at this age in steps, from 0 to 1. It
 * swells and fades for as long as it lasts, which no real bullet does, but
 * never so far that it cannot be seen. Shown plainly, as Second sight shows
 * them, it is steady and faint.
 */
export function phantomStrength(age: number, plain: boolean, look: Tuning['phantoms']): number {
  if (plain) return look.plainAlpha;
  const { faintest, fadeMs } = look;
  const turn = (age / Math.max(1, stepsIn(fadeMs))) * 2 * Math.PI;
  // It starts at its strongest, as the bullet it doubles does.
  return faintest + ((1 - faintest) * (1 + Math.cos(turn))) / 2;
}
