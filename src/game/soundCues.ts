import type { Tuning } from '../config/tuning';
import type { Tally } from '../sim/tally';

/**
 * The game's sounds, and what sets each one off. Each reads one count from
 * the world's tally (see src/sim/tally.ts) and its look from one group in
 * tuning.ts. The waveform is the one choice that is not a number.
 */
export const CUES = {
  shot: { count: (t: Tally) => t.shots, group: 'shotSound', wave: 'square' },
  enemyShot: { count: (t: Tally) => t.enemyVolleys, group: 'enemyShotSound', wave: 'triangle' },
  hit: { count: (t: Tally) => t.enemyHits, group: 'hitSound', wave: 'sine' },
  hurt: { count: (t: Tally) => t.playerHits, group: 'hurtSound', wave: 'sawtooth' },
  kill: { count: (t: Tally) => t.kills, group: 'killSound', wave: 'sine' },
} as const satisfies Record<
  string,
  { count: (t: Tally) => number; group: keyof Tuning; wave: OscillatorType }
>;

export type Cue = keyof typeof CUES;

export const CUE_NAMES = Object.keys(CUES) as Cue[];

/**
 * Turns the tally into the sounds due since the last frame. Each sound plays
 * once a frame at most, however many of its events the frame's steps held.
 */
export class CueReader {
  private seen = false;
  private readonly counts = Object.fromEntries(CUE_NAMES.map((cue) => [cue, 0])) as Record<
    Cue,
    number
  >;
  private readonly due: Cue[] = [];

  /**
   * The sounds for what the tally counted since the last read. The first read
   * gives none, so nothing that happened before the game could play is heard
   * late. The list is reused, so read it before the next call.
   */
  read(tally: Tally): readonly Cue[] {
    this.due.length = 0;
    for (const cue of CUE_NAMES) {
      const count = CUES[cue].count(tally);
      if (this.seen && count > this.counts[cue]) this.due.push(cue);
      this.counts[cue] = count;
    }
    this.seen = true;
    return this.due;
  }
}
