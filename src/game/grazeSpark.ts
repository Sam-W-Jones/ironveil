import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import type { Graze } from '../sim/graze';
import { stepsIn } from '../sim/time';

/** One of a spark's strokes. */
export interface Stroke {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** A near miss as it shows now: a few strokes that fly apart, away from the mech, and how strong they are. */
export interface Spark {
  readonly strokes: readonly Stroke[];
  readonly alpha: number;
}

/**
 * The spark of a near miss (plan, Phase 8), `fraction` of the way through the
 * step, or null once it has gone out. It is thin straight strokes, since a
 * bullet is a disc and salvage has rings, and a dull colour, since the sparks
 * of a hit are hot.
 */
export function sparkOf(
  { x, y, age }: Graze,
  mech: Point,
  { graze, grazeSpark: look }: Pick<Tuning, 'graze' | 'grazeSpark'>,
  fraction = 0,
): Spark | null {
  const share = (age + fraction) / Math.max(1, stepsIn(graze.sparkMs));
  if (share >= 1 || look.alpha <= 0) return null;
  const away = Math.atan2(y - mech.y, x - mech.x);
  const spread = (look.spreadDeg * Math.PI) / 180;
  // Fast at first, easing out as it fades.
  const from = look.travel * (1 - (1 - share) * (1 - share));
  const strokes = [-1, 0, 1].map((side) => {
    const cos = Math.cos(away + side * spread);
    const sin = Math.sin(away + side * spread);
    const to = from + look.length * (side === 0 ? 1 : 0.7);
    return { x0: x + cos * from, y0: y + sin * from, x1: x + cos * to, y1: y + sin * to };
  });
  return { strokes, alpha: look.alpha * (1 - share) };
}
