import { degreeMidi, STEPS_PER_BAR, type Layer, type MusicDef } from '../data/musicSchemas';

/**
 * What the music's data says, as plain numbers (plan, Phase 6): which notes
 * start when, at what pitch, length and loudness. Nothing here touches Web
 * Audio, so tests can check it without a sound card. Times are in seconds
 * from the start of a score; the conductor moves them onto the audio clock.
 */

/** One note of a layer. */
export interface ScoreNote {
  readonly layer: Layer;
  /** When it starts, in seconds from the start of the score. */
  readonly time: number;
  readonly midi: number;
  readonly hz: number;
  /** The length the data writes it, in seconds. */
  readonly length: number;
  readonly vel: number;
  /** Which bar of the score it is in, from 0. */
  readonly bar: number;
}

export const stepSeconds = (def: MusicDef): number => 60 / def.bpm / 4;
export const barSeconds = (def: MusicDef): number => STEPS_PER_BAR * stepSeconds(def);
export const midiHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** A rounding margin, so a time that is a whole step up to float error counts as that step. */
const EPSILON = 1e-9;

/**
 * The notes of one layer that start in [from, to), in seconds from the start
 * of the score. Two windows that meet, with the same number as one's `to` and
 * the other's `from`, share no note and leave no gap.
 */
export function notesBetween(def: MusicDef, layer: Layer, from: number, to: number): ScoreNote[] {
  const step = stepSeconds(def);
  const { bars } = def.layers[layer];
  const notes: ScoreNote[] = [];
  const last = Math.ceil(to / step - EPSILON);
  for (let k = Math.max(0, Math.ceil(from / step - EPSILON)); k < last; k++) {
    const bar = Math.floor(k / STEPS_PER_BAR);
    const at = k - bar * STEPS_PER_BAR;
    for (const [start, degree, length, vel] of bars[bar % bars.length]!) {
      if (start !== at) continue;
      const midi = degreeMidi(def, layer, degree);
      notes.push({
        layer,
        time: k * step,
        midi,
        hz: midiHz(midi),
        length: length * step,
        vel,
        bar,
      });
    }
  }
  return notes;
}
