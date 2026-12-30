import type { Tuning } from '../config/tuning';
import type { Vec } from './controls';

const NO_LEAN: Vec = { x: 0, y: 0 };

/**
 * How far the view should lean from the mech: toward the pointer's offset
 * from the middle of the view, scaled by `lean` and capped at `leanMax`.
 * Measuring from the middle of the view, not from the aim point in the room,
 * keeps the lean from feeding on itself as the view moves.
 */
export function leanTarget(
  pointer: Vec | null,
  view: { readonly width: number; readonly height: number },
  look: Pick<Tuning['camera'], 'lean' | 'leanMax'>,
): Vec {
  if (!pointer) return NO_LEAN;
  const x = (pointer.x - view.width / 2) * look.lean;
  const y = (pointer.y - view.height / 2) * look.lean;
  const length = Math.hypot(x, y);
  if (length <= look.leanMax) return { x, y };
  const scale = look.leanMax / length;
  return { x: x * scale, y: y * scale };
}

/**
 * Moves `current` toward `target`, covering about two thirds of the gap every
 * `smoothMs`, at any frame rate. A `smoothMs` of 0 or less jumps straight there.
 */
export function easeToward(current: Vec, target: Vec, elapsedMs: number, smoothMs: number): Vec {
  if (smoothMs <= 0) return target;
  const share = 1 - Math.exp(-Math.max(elapsedMs, 0) / smoothMs);
  return {
    x: current.x + (target.x - current.x) * share,
    y: current.y + (target.y - current.y) * share,
  };
}
