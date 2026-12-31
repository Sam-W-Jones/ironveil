import type { Tuning } from '../config/tuning';
import { wordMs, type WordsLook } from '../ui/wordsRule';
import type { LaunchLine } from './schema';

/** When one line is on the screen, in milliseconds from the start. */
export interface Slot {
  readonly line: LaunchLine;
  readonly from: number;
  readonly to: number;
}

/** What the timing of the words reads of the tuning. */
type Timing = Pick<Tuning['launch'], 'leadMs' | 'gapMs'>;

/**
 * Where each line goes, one at a time, after a moment with the picture alone.
 * `end` is when the last has been read, which the picture's beats wait for.
 */
export function schedule(
  lines: readonly LaunchLine[],
  timing: Timing,
  /** How long a line stays is the words' rule (src/ui/wordsRule.ts), the same as for every other text. */
  words: WordsLook,
): { readonly slots: readonly Slot[]; readonly end: number } {
  let at = timing.leadMs;
  const slots = lines.map((line) => {
    const slot = { line, from: at, to: at + wordMs(line.text, words) };
    at = slot.to + timing.gapMs;
    return slot;
  });
  return { slots, end: slots.at(-1)?.to ?? timing.leadMs };
}
