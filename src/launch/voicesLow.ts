import type { Tuning } from '../config/tuning';
import { dirt, eased, pushed, pushOf } from './desk';
import type { Slope } from './score';
import { filter, glide, hzOf, shape, tone } from './sources';
import type { Play } from './voices';

/** The voices that carry the weight: a sub, a saw bass, its pulse, and a drone. */

type Look = Tuning['launchVoices'];

/** Both ends of a value that may move. */
export const ends = (slope: Slope): readonly [number, number] =>
  typeof slope === 'number' ? [slope, slope] : slope;

/** Where a filter `open` this far stands, from 0 to 1. */
export const openAt = (open: number, { shutHz, openHz }: Look): number =>
  shutHz * (openHz / shutHz) ** open;

/** A sine alone, with nothing in it to hear on a small speaker: the bus's own drive adds that. */
export const sub: Play<'sub'> = (place, note, at, long, look) => {
  const gain = shape(
    place,
    at,
    long,
    note.vel * look.sub,
    (note.rise ?? 12) / 1000,
    note.fall === undefined ? Math.min(0.3, long * 0.3) : note.fall / 1000,
  );
  const { pitch, to = pitch } = note;
  const { frequency } = tone(place.context, gain, 'sine', hzOf(pitch), at, at + long);
  glide(frequency, hzOf(pitch), hzOf(to), at, at + long);
};

/** Three saws in a filter have about this much too much between them for the distortion to begin at. */
const TAMED = 0.42;

export const bass: Play<'bass'> = (place, note, at, long, look) => {
  const { context } = place;
  const end = at + long;
  const { pitch, to = pitch } = note;
  const [dry, wet] = ends(note.drive ?? 0).map((drive) => pushOf(drive, look.driveMost));
  const level = note.vel * look.bass * eased(Math.sqrt(dry * wet));
  const gain = shape(place, at, long, level, (note.rise ?? 6) / 1000, Math.min(0.14, long * 0.3));
  const into = dirt(context, gain, 1, true);
  glide(into.gain, pushed(dry) * TAMED, pushed(wet) * TAMED, at, end);
  const [shut, open] = ends(note.open).map((share) => openAt(share, look));
  const mute = filter(context, into, 'lowpass', shut, look.bassBite);
  glide(mute.frequency, shut, open, at, end);
  // Apart by so many beats a second, and not by cents: they drift as slowly on every note.
  for (const off of [0, look.bassBeat, look.bassBeat * -0.62]) {
    const { frequency } = tone(context, mute, 'sawtooth', hzOf(pitch) + off, at, end);
    glide(frequency, hzOf(pitch) + off, hzOf(to) + off, at, end);
  }
};

export const pulse: Play<'pulse'> = (place, note, at, long, look) => {
  const { context } = place;
  const end = at + long;
  const times = pushOf(note.drive ?? 0, look.driveMost);
  const gain = shape(place, at, long, note.vel * look.pulse * eased(times), 0.0025, long * 0.35);
  const into = dirt(context, gain, times * TAMED, false);
  const from = openAt(note.open, look);
  const mute = filter(context, into, 'lowpass', from, look.pulseBite);
  glide(mute.frequency, from, Math.max(40, from / 2 ** look.pulseSnap), at, at + long * 0.75);
  const hz = hzOf(note.pitch);
  tone(context, mute, 'sawtooth', hz, at, end, 6);
  tone(context, mute, 'sawtooth', hz / 2, at, end, -5);
};

/** The least a drone's filter is open, and how much further it opens as it gets rougher. */
const [HUM, RASP] = [0.32, 0.42];

export const drone: Play<'drone'> = (place, note, at, long, look) => {
  const { context } = place;
  const end = at + long;
  const { pitch, apart = 1, rise = note.ms * 0.12 } = note;
  const rough = ends(note.rough);
  const [dry, wet] = rough.map((share) => pushOf(share, look.driveMost));
  const level = note.vel * look.drone * eased(Math.sqrt(dry * wet));
  const gain = shape(place, at, long, level, rise / 1000, Math.min(0.4, long * 0.2));
  const into = dirt(context, gain, 1, true);
  glide(into.gain, pushed(dry) * TAMED, pushed(wet) * TAMED, at, end);
  const [shut, open] = rough.map((share) => openAt(HUM + RASP * share, look));
  const mute = filter(context, into, 'lowpass', shut, 1.2);
  glide(mute.frequency, shut, open, at, end);
  // It is in the distortion that the two rub: what is heard is mostly the difference between them.
  for (const off of [0, apart]) tone(context, mute, 'sawtooth', hzOf(pitch + off), at, end);
};
