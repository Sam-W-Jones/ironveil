import type { Tuning } from '../config/tuning';
import { TAKES, type TakeId } from './takes';
import type { Cues } from './timeline';

/**
 * The launch's own piece of music, as notes on the same beat as its cuts. There are several, one
 * to a file in src/launch/takes, each written for the cues it is given: this file says what a
 * note is, and sees to what all of them share, the held breath and the hole a dark ring leaves.
 */

/** The three groups of voices: see desk.ts. */
export type Bus = 'drums' | 'low' | 'high';

/** From one value to another over the length of a note, or one value for all of it. 0 to 1. */
export type Slope = number | readonly [from: number, to: number];

interface Sounding {
  /** When, in milliseconds from the start of the launch. */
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
  /** The floor: a sine. It slides to `to` over its length, and takes `rise` ms to come up. */
  | (Held & {
      readonly voice: 'sub';
      readonly pitch: number;
      readonly to?: number;
      readonly rise?: number;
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
  | (Struck & { readonly voice: 'hat' })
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
      readonly drive?: number;
    })
  | (Held & {
      readonly voice: 'pad';
      readonly pitches: readonly number[];
      readonly open: Slope;
      readonly rise?: number;
    })
  /** One voice that glides through its notes: each is so many ms after the first, and a pitch. */
  | (Held & {
      readonly voice: 'lead';
      readonly line: readonly (readonly [after: number, pitch: number])[];
      readonly open: Slope;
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
  /** A voice a take makes for itself. Its pitches are named so that they can be checked. */
  | (Held & {
      readonly voice: 'own';
      readonly pitches: readonly number[];
      readonly bus?: Bus;
      readonly make: Own;
    });

export type Voice = Note['voice'];

/** What a take's own voice does: makes nodes into `out` that last from `at` to `at + long`, in seconds. */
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

/** How a take differs from the tuning's levels: each is a share of what is there, 1 unless it says so. */
export type Mix = Readonly<
  Partial<Record<'volume' | 'drums' | 'low' | 'high' | 'room' | 'dip' | 'drive', number>>
>;

/** What a take writes. */
export interface Piece {
  readonly notes: readonly Note[];
  readonly mix?: Mix;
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

/** What a take is written on. */
export interface Sheet {
  readonly cues: Cues;
  readonly beat: number;
  /** The rings that light before the breath. One that stays dark is not among them. */
  readonly rings: readonly Ring[];
}
export type Take = (sheet: Sheet) => Piece;

/** A note whose length is known, whether or not it was written with one. */
export type Timed = Note & { readonly ms: number };

/** A piece ready to be played, in order. */
export interface Score {
  readonly notes: readonly Timed[];
  readonly chokes: readonly Choke[];
  readonly mix: Mix;
}

/** Writes the piece for these cues. `dark` is the ring that does not light, or -1. */
export function scoreOf(
  id: TakeId,
  cues: Cues,
  { launchVoices, launchMusic }: Pick<Tuning, 'launchVoices' | 'launchMusic'>,
  dark = -1,
): Score {
  const { beat, hush, fire } = cues;
  const all = cues.rings.slice(0, -1).map((at, i, { length }) => ({
    ...{ i, at, share: i / (length - 1) },
    ms: (cues.rings[i + 1] ?? hush) - at,
  }));
  const piece = TAKES[id]({ cues, beat, rings: all.filter(({ i }) => i !== dark) });
  const chokes: Choke[] = [
    { at: hush, ms: fire - hush, slide: piece.slide ?? 0 },
    ...(piece.chokes ?? []),
  ];
  const gap = all[dark];
  if (gap) chokes.push({ at: gap.at, ms: gap.ms, left: launchMusic.hole });
  const notes = piece.notes
    .map((written) => {
      const note = timed(written, launchVoices);
      // What rings on into the breath is over when it is: it does not come back with the shot.
      return note.at < hush ? { ...note, ms: Math.min(note.ms, fire - note.at) } : note;
    })
    .flatMap((note) => (gap ? roundHole(note, gap, beat) : [note]));
  const inOrder = (a: { at: number }, b: { at: number }): number => a.at - b.at;
  const level = launchMusic[`${id}Level`];
  return {
    notes: notes.sort(inOrder),
    chokes: chokes.sort(inOrder),
    mix: { ...piece.mix, volume: (piece.mix?.volume ?? 1) * level },
  };
}

/** A note with its length: a blow that says none rings for as long as the tuning says. */
export function timed(note: Note, look: Tuning['launchVoices']): Timed {
  const { ms } = note;
  if (ms !== undefined) return { ...note, ms };
  const own = { kick: look.kickMs, snare: look.snareMs, hat: look.hatMs, metal: look.metalMs };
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
