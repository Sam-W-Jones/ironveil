import type { Tuning } from '../config/tuning';
import type { Desk } from './desk';
import type { Bus, Note, Timed, Voice } from './score';
import { gainOf, type Outlet } from './sources';
import { hat, kick, metal, snare } from './voicesHard';
import { brass, lead, pad, sweep } from './voicesHeld';
import { bass, drone, pulse, sub } from './voicesLow';

/** What plays each voice, and which bus it goes to. */

/** Where one note goes, and the desk behind it. */
export interface Place extends Outlet {
  readonly desk: Desk;
}
/** How one kind of note is made: its nodes, from `at` for `long`, both in seconds. */
export type Play<V extends Voice> = (
  place: Place,
  note: Extract<Note, { voice: V }>,
  at: number,
  long: number,
  look: Tuning['launchVoices'],
) => void;

const PLAY: { readonly [V in Voice]: Play<V> } = {
  ...{ sub, bass, pulse, drone },
  ...{ kick, snare, hat, metal },
  ...{ brass, pad, lead, sweep },
  own: (place, note, at, long, look) => note.make(place, at, long, note.vel, look),
};

const BUS: Readonly<Record<Voice, Bus>> = {
  ...{ sub: 'low', bass: 'low', pulse: 'low', drone: 'low' },
  ...{ kick: 'drums', snare: 'drums', hat: 'drums', metal: 'drums' },
  ...{ brass: 'high', pad: 'high', lead: 'high', sweep: 'high', own: 'high' },
};

/** Plays one note, `at` in seconds on the audio clock. */
export function playNote(desk: Desk, note: Timed, at: number, look: Tuning['launchVoices']): void {
  const { context, noise } = desk;
  let out = desk.buses[note.voice === 'own' ? (note.bus ?? BUS.own) : BUS[note.voice]];
  if (note.pan) {
    const panner = context.createStereoPanner();
    panner.pan.value = note.pan;
    panner.connect(out);
    out = panner;
  }
  if (note.room) {
    const wet = gainOf(context, out, 1);
    wet.connect(gainOf(context, desk.room, note.room));
    out = wet;
  }
  const play = PLAY[note.voice] as Play<Voice>;
  play({ context, noise, out, desk }, note, at, note.ms / 1000, look);
}
