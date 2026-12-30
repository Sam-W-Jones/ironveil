import type { Tuning } from '../config/tuning';
import type { LaunchLine } from './schema';

/** When one line is on the screen, in milliseconds from the start. */
export interface Slot {
  readonly line: LaunchLine;
  readonly from: number;
  readonly to: number;
}

/** What the timing of the words reads of the tuning. */
type Timing = Pick<Tuning['launch'], 'leadMs' | 'lineBaseMs' | 'lineLetterMs' | 'gapMs'>;

/** How long a line stays up: a base, and a time for each letter, so that a long one can be read. */
export const lineMs = (text: string, timing: Timing): number =>
  timing.lineBaseMs + timing.lineLetterMs * text.length;

/**
 * Where each line goes, one at a time, after a moment with the picture alone.
 * `end` is when the last has been read, which the picture's beats wait for.
 */
export function schedule(
  lines: readonly LaunchLine[],
  timing: Timing,
): { readonly slots: readonly Slot[]; readonly end: number } {
  let at = timing.leadMs;
  const slots = lines.map((line) => {
    const slot = { line, from: at, to: at + lineMs(line.text, timing) };
    at = slot.to + timing.gapMs;
    return slot;
  });
  return { slots, end: slots.at(-1)?.to ?? timing.leadMs };
}
