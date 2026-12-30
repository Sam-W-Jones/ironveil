import type { Color } from 'three';
import type { Tuning } from '../config/tuning';
import type { MarkLook } from './marks';

/** Ways to make the looks of marks without making new ones each frame. */

/**
 * Keeps what `make` made from the tuning, and makes it again only when a
 * value `key` names has changed.
 */
export function lookMaker<T>(
  key: (tuning: Tuning) => string,
  make: (tuning: Tuning) => T,
): (tuning: Tuning) => T {
  let last: string | null = null;
  let made: T | null = null;
  return (tuning) => {
    const wanted = key(tuning);
    if (made === null || wanted !== last) {
      made = make(tuning);
      last = wanted;
    }
    return made;
  };
}

type Loose = { -readonly [K in keyof MarkLook]: MarkLook[K] };

const ring: Loose = { colour: null as unknown as Color, alpha: 1 };

/**
 * A ring in the light of `look`, `width` pixels wide at `radius`. Every call
 * gives the same object back, so add the mark before asking for another.
 */
export function ringOf(look: MarkLook, width: number, radius: number): MarkLook {
  ring.colour = look.colour;
  ring.alpha = width > 0 ? look.alpha : 0;
  ring.light = look.light ?? 0;
  ring.soft = 0.5;
  ring.hole = Math.max(0.01, 1 - width / Math.max(width, radius));
  return ring;
}
