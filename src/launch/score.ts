import type { Tuning } from '../config/tuning';
import { piece } from './piece';
import type { Cues } from './timeline';

/**
 * The launch's own piece of music, as notes on the same beat as its cuts. piece.ts writes it for
 * the cues it is given: this file says what a note is, and sees to the held breath and to the
 * hole a dark ring leaves.
 */

/** The three groups of voices: see desk.ts. */
export type Bus = 'drums' | 'low' | 'high';

/** From one value to another over the length of a note, or one value for all of it. 0 to 1. */
export type Slope = number | readonly [from: number, to: number];

/** Notes one voice glides through: each is so many ms after the first, and a pitch. */
export type Line = readonly (readonly [after: number, pitch: number])[];

interface Sounding {
  /** When, in milliseconds from the start of the launch, or for the last stroke from the blow. */
  readonly at: number;
  /** How hard, from 0 to 1. */
  readonly vel: number;
  /** More of the dark room than its bus gives, from 0 to 1, and which side it is on, from -1 to 1. */
  readonly room?: number;
  readonly pan?: number;
}
interface Held extends Sounding {
  readonly ms: number;
}
/** A blow: it rings for as long as the tuning says, unless it says itself. */
interface Struck extends Sounding {
  readonly ms?: number;
}

/** Pitches are MIDI numbers: 38 is the D of a bass, 62 the one above middle C. Halves are allowed. */
export type Note =
  /** The floor: a sine. It slides to `to` over its length, and takes `rise` ms to come up and `fall` to die away. */
  | (Held & {
      readonly voice: 'sub';
      readonly pitch: number;
      readonly to?: number;
      readonly rise?: number;
      readonly fall?: number;
    })
  /** Three saws that drift, through a filter, into distortion. */
  | (Held & {
      readonly voice: 'bass';
      readonly pitch: number;
      readonly to?: number;
      readonly open: Slope;
      readonly drive?: Slope;
      readonly rise?: number;
    })
  /** One step of a pulse: its filter snaps shut from `open`. every() in writing.ts writes a row of them. */
  | (Held & {
      readonly voice: 'pulse';
      readonly pitch: number;
      readonly open: number;
      readonly drive?: number;
    })
  /** Two notes `apart` semitones apart, rubbing. `rough` opens the filter and drives them, both. */
  | (Held & {
      readonly voice: 'drone';
      readonly pitch: number;
      readonly apart?: number;
      readonly rough: Slope;
      readonly rise?: number;
    })
  /** `dip` is how far it pushes the rest down, 1 unless it says so; `click` how much of its click it has. */
  | (Struck & {
      readonly voice: 'kick';
      readonly pitch?: number;
      readonly dip?: number;
      readonly click?: number;
    })
  /** `gate` is how much goes to the short room that is cut off. */
  | (Struck & { readonly voice: 'snare'; readonly gate?: number })
  | (Struck & {
      readonly voice: 'metal';
      readonly pitch: number;
      readonly ratio?: number;
      readonly index?: number;
    })
  /** A chord of saws behind one filter, that opens until `peak`, a share of its length, and shuts again. */
  | (Held & {
      readonly voice: 'brass';
      readonly pitches: readonly number[];
      readonly open: Slope;
      readonly peak?: number;
      readonly rise?: number;
      readonly fall?: number;
      readonly drive?: number;
    })
  /** Noise and a tone that rise to a sudden end, or fall away from a sudden start. */
  | (Held & {
      readonly voice: 'sweep';
      readonly up: boolean;
      readonly pitch: number;
      readonly octaves?: number;
      readonly noise?: number;
    })
  /** A voice the piece makes for itself. Its pitches, and its line if it goes from one to the next, are named so that they can be checked. */
  | (Held & {
      readonly voice: 'own';
      readonly pitches: readonly number[];
      readonly line?: Line;
      readonly make: Own;
    });

export type Voice = Note['voice'];

/** What the piece's own voice does: makes nodes into `out` that last from `at` to `at + long`, in seconds. */
export type Own = (
  outlet: {
    readonly context: BaseAudioContext;
    readonly out: AudioNode;
    readonly noise: AudioBuffer;
  },
  at: number,
  long: number,
  vel: number,
  look: Tuning['launchVoices'],
) => void;

/** A stretch in which the music is shut, or most of it. */
export interface Choke {
  readonly at: number;
  readonly ms: number;
  /** How much is left, from 0 to 1: none unless it says so. */
  readonly left?: number;
  /** How long it takes to slide down in pitch as it stops, in milliseconds. 0, and it is cut. */
  readonly slide?: number;
}

/** What is written for some cues. */
export interface Piece {
  readonly notes: readonly Note[];
  /** What the landing's blow strikes: its times are counted from that. */
  readonly last: readonly Note[];
  /** How long it slides down as the breath is held, in milliseconds. 0, and it is cut off. */
  readonly slide?: number;
  /** Other moments at which all of it is shut. The breath and a dark ring's are seen to already. */
  readonly chokes?: readonly Choke[];
}

/** A ring that lights: when, how long until the next one does, and how far along the barrel, from 0 to 1. */
export interface Ring {
  readonly i: number;
  readonly at: number;
  readonly ms: number;
  readonly share: number;
}

/** What the piece is written on. */
export interface Sheet {
  readonly cues: Cues;
  readonly beat: number;
  /** The rings that light before the breath. One that stays dark is not among them. */
  readonly rings: readonly Ring[];
  /** About when the landing strikes: a beat after the launch's last picture. */
  readonly blow: number;
}
export type Write = (sheet: Sheet) => Piece;

/** A note whose length is known, whether or not it was written with one. */
export type Timed = Note & { readonly ms: number };

/** A piece ready to be played, in order. */
export interface Score {
  readonly notes: readonly Timed[];
  readonly chokes: readonly Choke[];
  readonly last: readonly Timed[];
}

/** Writes the piece for these cues. `dark` is the ring that does not light, or -1. */
export function scoreOf(
  cues: Cues,
  { launchVoices, launchMusic }: Pick<Tuning, 'launchVoices' | 'launchMusic'>,
  dark = -1,
): Score {
  const { beat, hush, fire, end } = cues;
  const all = cues.rings.slice(0, -1).map((at, i, { length }) => ({
    ...{ i, at, share: i / (length - 1) },
    ms: (cues.rings[i + 1] ?? hush) - at,
  }));
  const rings = all.filter(({ i }) => i !== dark);
  const written = piece({ cues, beat, rings, blow: end + beat });
  const chokes: Choke[] = [
    { at: hush, ms: fire - hush, slide: written.slide ?? 0 },
    ...(written.chokes ?? []),
  ];
  const gap = all[dark];
  if (gap) chokes.push({ at: gap.at, ms: gap.ms, left: launchMusic.hole });
  const notes = written.notes
    .map((one) => {
      const note = timed(one, launchVoices);
      // What rings on into the breath is over when it is: it does not come back with the shot.
      return note.at < hush ? { ...note, ms: Math.min(note.ms, fire - note.at) } : note;
    })
    .flatMap((note) => (gap ? roundHole(note, gap, beat) : [note]));
  const inOrder = (a: { at: number }, b: { at: number }): number => a.at - b.at;
  return {
    notes: notes.sort(inOrder),
    chokes: chokes.sort(inOrder),
    last: written.last.map((note) => timed(note, launchVoices)).sort(inOrder),
  };
}

/** A note with its length: a blow that says none rings for as long as the tuning says. */
export function timed(note: Note, look: Tuning['launchVoices']): Timed {
  const { ms } = note;
  if (ms !== undefined) return { ...note, ms };
  const own = { kick: look.kickMs, snare: look.snareMs, metal: look.metalMs };
  return { ...note, ms: own[note.voice as keyof typeof own] };
}

/** Rounding: times that should be equal may be this far apart, in milliseconds. */
const HAIR = 0.5;

/** Where a ring stays dark nothing begins. What would, and lasts, begins after it instead. */
function roundHole(note: Timed, { at, ms }: Ring, beat: number): readonly Timed[] {
  if (note.at < at - HAIR || note.at >= at + ms - HAIR) return [note];
  const late = at + ms - note.at;
  if (note.ms < beat * 2 || note.ms <= late) return [];
  return [{ ...note, at: note.at + late, ms: note.ms - late }];
}
