import type { Cues } from './timeline';

/**
 * The launch's own piece of music, as notes on the same beat as its cuts. It
 * is in D, the Upper Yards' own key and the game's darkest: a drum figure
 * under the clamps, a run that climbs a note with every ring, silence, three
 * full chords that lift from the shot, and a short theme on the pose, which
 * lands as the mech turns over, and rings out.
 */

/** What plays a note. */
export type Voice = 'drum' | 'tom' | 'low' | 'run' | 'chord' | 'theme' | 'bell';

export interface Note {
  /** When, in milliseconds from the start of the launch, and for how long. */
  readonly at: number;
  readonly ms: number;
  /** Its pitch, as a MIDI number: 62 is the D above middle C. */
  readonly pitch: number;
  /** How hard, from 0 to 1. */
  readonly vel: number;
  readonly voice: Voice;
}

/** The run, in the five beats the rings have, and one more for the last: D minor, up two octaves and a half. */
const RUN: readonly (readonly number[])[] = [
  [50, 57],
  [53, 57, 62],
  [58, 62, 65, 69],
  [60, 64, 67, 72, 74, 76],
  [69, 73, 76, 79, 81, 82, 85, 88],
];
/** The low note under each of those beats. */
const UNDER = [38, 41, 34, 36, 33] as const;

/** The three chords that lift: B flat as it is fired, C on the way down the barrel, and D for the pose. */
const CHORDS = {
  shot: [34, 46, 53, 58, 62, 65, 70],
  climb: [36, 48, 55, 60, 64, 67, 72],
  out: [41, 53, 57, 60],
  gather: [36, 55, 60, 62, 67],
  open: [38, 50, 57, 62, 66, 69, 74],
  lift: [31, 43, 55, 59, 62, 67, 71],
  lean: [36, 48, 55, 60, 64, 67],
  last: [26, 38, 50, 57, 62],
} as const;

/** The theme: how many beats after the wings open, how long, and which note. */
const THEME: readonly (readonly [at: number, long: number, pitch: number])[] = [
  [-0.5, 0.5, 69],
  [0, 1.25, 74],
  [1.25, 0.25, 74],
  [1.5, 0.5, 76],
  [2, 0.75, 78],
  [2.75, 0.75, 81],
  [3.5, 0.5, 79],
];

/** Writes the piece for these cues. A ring that stays dark, by its number, has no note. */
export function scoreOf(cues: Cues, dark = -1): readonly Note[] {
  const { beat, touch, hush, fire, muzzle, open, dive, shots } = cues;
  const notes: Note[] = [];
  const add = (voice: Voice, at: number, beats: number, pitch: number, vel: number): void =>
    void notes.push({ voice, at, ms: beats * beat, pitch, vel });
  const chord = (at: number, beats: number, pitches: readonly number[], vel: number): void =>
    pitches.forEach((pitch) => add('chord', at, beats, pitch, vel));

  // The drums begin as its feet meet the sled, and leave room for each clamp.
  for (let i = 0; touch + i * beat < shots.rails.from - 1; i++) {
    const at = touch + i * beat;
    const later = at >= shots.eyes.from;
    add('drum', at, 1, 38, i % 2 === 0 ? 0.8 : 0.5);
    if (later) add('drum', at + beat * 0.75, 0.5, 38, 0.34);
    if (later && i % 2) add('tom', at + beat * 0.5, 0.5, 45, 0.3);
  }
  // A low D wakes with its eyes, and swells until the rails begin.
  for (let at = shots.eyes.from; at < shots.rails.from - 1; at += beat * 2) {
    const grown = (at - shots.eyes.from) / (shots.rails.from - shots.eyes.from);
    const long = Math.min(2, (shots.rails.from - at) / beat);
    add('low', at, long, 38, 0.4 + 0.35 * grown);
    add('low', at, long, 45, 0.16 + 0.3 * grown);
  }
  climb(cues, dark, add);
  // One thin note is left hanging where the run stopped.
  add('bell', hush, 2, 86, 0.16);

  add('drum', fire, 2, 33, 1);
  chord(fire, 2, CHORDS.shot, 1);
  chord(fire + beat * 2, 2, CHORDS.climb, 0.92);
  // All the way down the barrel the drums run in sixteenths, and grow.
  const steps = Math.round((shots.out.from - fire) / beat) * 4;
  for (let i = 2; i < steps; i++) {
    const strong = i % 4 === 0;
    add(
      strong ? 'drum' : 'tom',
      fire + (i * beat) / 4,
      0.4,
      strong ? 38 : 43 + (i % 3) * 2,
      strong ? 0.75 : 0.2 + 0.22 * (i / steps),
    );
  }
  // Outside, the drums stop at once.
  add('drum', muzzle, 2, 31, 0.55);
  chord(muzzle, (shots.pose.from - muzzle) / beat, CHORDS.out, 0.5);
  chord(shots.pose.from, 1, CHORDS.gather, 0.62);
  add('drum', open, 2, 38, 0.95);
  chord(open, 2, CHORDS.open, 1);
  chord(open + beat * 2, 1.5, CHORDS.lift, 0.85);
  chord(open + beat * 3.5, 0.5, CHORDS.lean, 0.8);
  for (const [at, long, pitch] of THEME) add('theme', open + at * beat, long, pitch, 0.9);
  // It lands as the mech turns over: an open fifth, and only then the minor third.
  add('theme', dive, 3, 74, 0.95);
  add('drum', dive, 2, 38, 0.8);
  chord(dive, 2.6, CHORDS.last, 0.7);
  add('bell', dive + beat, 2, 77, 0.22);
  return notes.sort((a, b) => a.at - b.at);
}

/** The run, with a note for each ring as it lights, over a low note and a drum for each beat, all of it growing. */
function climb(
  { rings, hush }: Cues,
  dark: number,
  add: (voice: Voice, at: number, beats: number, pitch: number, vel: number) => void,
): void {
  const from = rings[0];
  const long = (hush - from) / RUN.length;
  RUN.forEach((group, i) => {
    const at = from + i * long;
    add('low', at, 1, UNDER[i], 0.55 + i * 0.1);
    add('low', at, 1, UNDER[i] + 12, 0.35 + i * 0.1);
    add('drum', at, 1, 38, 0.6 + i * 0.08);
    if (i >= 2) add('drum', at + long / 2, 0.5, 38, 0.4 + i * 0.08);
  });
  RUN.flat().forEach((pitch, i) => {
    if (i === dark) return;
    const grown = i / RUN.flat().length;
    add('run', rings[i], 0.8 - 0.45 * grown, pitch, 0.5 + 0.45 * grown);
    add('run', rings[i], 0.8 - 0.45 * grown, pitch - 12, 0.25 + 0.35 * grown);
  });
}
