import type { Note } from '../../src/launch/score';
import type { Cues } from '../../src/launch/timeline';

/**
 * What the launch's music may not have, as far as its notes can show it. The owner found the launch's first
 * piece too cheerful and too much like an old platform game: these are the things that made it so.
 */

/** Middle C is 60: the A above the treble stave's middle, and the A under middle C. */
const [HIGHEST, PLUCKED] = [81, 57];
/** Struck metal above this rings like a bell. */
const BELL = 62;
const LONGEST_TUNE = 4;
const [D, E_FLAT, E, F, F_SHARP, G, A, B_FLAT, C] = [2, 3, 4, 5, 6, 7, 9, 10, 0];
/** D minor and D Phrygian together. */
const DARK_KEY = new Set([D, E_FLAT, E, F, G, A, B_FLAT, C]);
/** What share of what sounds has to be in it. The rest may rub. */
const IN_KEY = 0.85;

interface Tone {
  readonly at: number;
  readonly end: number;
  readonly pitch: number;
  readonly vel: number;
}

/** Every pitch a note is written with. A sweep has none: it passes through all of them. */
export function tonesOf(note: Note): readonly Tone[] {
  const { at, vel } = note;
  const end = at + (note.ms ?? 200);
  const all = (pitches: readonly number[]) => pitches.map((pitch) => ({ at, end, pitch, vel }));
  switch (note.voice) {
    case 'sub':
    case 'bass':
      return all([note.pitch, ...(note.to === undefined ? [] : [note.to])]);
    case 'pulse':
      return all([note.pitch]);
    case 'drone':
      return all([note.pitch, note.pitch + (note.apart ?? 1)]);
    case 'brass':
      return all(note.pitches);
    case 'own': {
      const { line, pitches } = note;
      if (!line) return all(pitches);
      return line.map(([after, pitch], i) => ({
        ...{ at: at + after, pitch, vel },
        end: at + (line[i + 1]?.[0] ?? note.ms),
      }));
    }
    default:
      return [];
  }
}

/** Which of the twelve a pitch is, to the nearest. */
const pitchClass = (pitch: number): number => ((Math.round(pitch) % 12) + 12) % 12;

/** Whether a note is one voice that goes from one pitch to the next. */
const isLine = (note: Note): boolean => note.voice === 'own' && note.line !== undefined;

/** The notes that are heard as a tune: a line's, and any held voice's that change within a beat and a half. */
function tunes(notes: readonly Note[], beat: number): readonly (readonly Tone[])[] {
  return (['line', 'brass', 'own'] as const).flatMap((kind) => {
    const tones = notes
      .filter((note) =>
        isLine(note) ? kind === 'line' : note.voice === kind && (note.ms ?? 0) < beat * 1.5,
      )
      .flatMap((note) => {
        const all = tonesOf(note);
        return kind === 'line' ? all : [all.reduce((a, b) => (b.pitch > a.pitch ? b : a))];
      });
    const phrases: Tone[][] = [];
    for (const tone of tones) {
      const phrase = phrases.at(-1);
      if (phrase && tone.at - phrase.at(-1)!.end < beat) phrase.push(tone);
      else phrases.push([tone]);
    }
    return phrases;
  });
}

/** Everything about some notes that is not allowed, in words. */
export function faultsIn(notes: readonly Note[], cues: Cues): readonly string[] {
  const { beat, rings, hush, tip } = cues;
  const faults: string[] = [];
  const tones = notes.flatMap(tonesOf);
  const spot = (at: number): string => `at ${Math.round(at)} ms`;

  for (const { at, pitch } of tones) {
    if (Math.abs((((pitch % 12) + 12) % 12) - F_SHARP) < 0.5)
      faults.push(`a major third over D, ${spot(at)}`);
    if (pitch > HIGHEST) faults.push(`a note above A5, ${pitch} ${spot(at)}`);
  }
  for (const note of notes) {
    if (note.voice === 'metal' && note.pitch > BELL) faults.push(`a bell, ${spot(note.at)}`);
    if (note.voice === 'pulse' && note.pitch > PLUCKED)
      faults.push(`a plucked tune, ${note.pitch} ${spot(note.at)}`);
  }

  // The lowest thing that sounds, as it changes: B flat, C, D is the fanfare.
  const roots: number[] = [];
  const held = notes.filter((note) => !isLine(note)).flatMap(tonesOf);
  for (const { at } of held) {
    const under = held.filter((tone) => tone.at <= at && tone.end > at + 1);
    if (under.length === 0) continue;
    const root = pitchClass(Math.min(...under.map(({ pitch }) => pitch)));
    if (roots.at(-1) !== root) roots.push(root);
    if (roots.slice(-3).join() === [B_FLAT, C, D].join()) faults.push(`the fanfare, ${spot(at)}`);
  }

  // Nothing climbs with the rings, a note at a time or by leaps, in any one voice.
  for (const voice of new Set(notes.map((note) => note.voice))) {
    const tops: number[] = [];
    for (const note of notes) {
      if (note.voice !== voice || note.at < rings[0]! - 1 || note.at >= hush) continue;
      const own = note.voice === 'metal' ? [note.pitch] : tonesOf(note).map(({ pitch }) => pitch);
      if (own.length > 0) tops.push(Math.max(...own));
    }
    let rises = 0;
    for (let i = 1; i < tops.length; i++) {
      if (tops[i] === tops[i - 1]) continue;
      rises = tops[i]! > tops[i - 1]! ? rises + 1 : 0;
      if (rises > 2) {
        faults.push(`the ${voice} climbs with the rings`);
        break;
      }
    }
  }

  for (const tune of tunes(notes, beat)) {
    const [first] = tune;
    if (tune.length > LONGEST_TUNE) faults.push(`a tune of ${tune.length}, ${spot(first!.at)}`);
    for (const { at } of tune)
      if (at > tip - beat - 1 && at < tip - 1) faults.push(`a pick-up to the fall, ${spot(at)}`);
    for (let i = 2; i < tune.length; i++) {
      const long = tune[i - 1]!.at - tune[i - 2]!.at;
      const short = tune[i]!.at - tune[i - 1]!.at;
      const times = long / short;
      const dotted = times > 2.6 && times < 3.4 && short <= beat * 0.51;
      const swung = times > 1.8 && times < 2.2 && long + short <= beat * 1.02;
      if (dotted || swung) faults.push(`a skipping rhythm, ${spot(tune[i - 2]!.at)}`);
    }
  }

  const weigh = (some: readonly Tone[]): number =>
    some.reduce((sum, { at, end, vel }) => sum + (end - at) * vel, 0);
  const inKey = weigh(tones.filter(({ pitch }) => DARK_KEY.has(pitchClass(pitch))));
  if (tones.length > 0 && inKey < weigh(tones) * IN_KEY) faults.push('it leaves D');
  return faults;
}
