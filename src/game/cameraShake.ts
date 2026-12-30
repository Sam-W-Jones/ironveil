import type { Tuning } from '../config/tuning';
import { STEP_MS } from '../sim/time';
import type { Vec } from './controls';

const STILL: Vec = { x: 0, y: 0 };

/**
 * How far a hit on you has thrown the view, `sinceHit` steps after it, or
 * null before any. It swings a few times, less each time, along a line that
 * differs from hit to hit. It is worked out from the step alone, so it holds
 * still while the game does, and is the same at any frame rate.
 */
export function shakeOf(
  sinceHit: number | null,
  tick: number,
  { shake, shakeMs }: Tuning['camera'],
): Vec {
  if (sinceHit === null || shake <= 0) return STILL;
  const share = (sinceHit * STEP_MS) / Math.max(1, shakeMs);
  if (share >= 1) return STILL;
  const swing = shake * (1 - share) ** 2 * Math.cos(share * Math.PI * 5);
  const way = Math.floor(tick - sinceHit) * 2.4;
  return { x: Math.cos(way) * swing, y: Math.sin(way) * swing };
}
