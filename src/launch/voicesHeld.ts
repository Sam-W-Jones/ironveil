import { dirt, eased, pushOf } from './desk';
import { filter, gainOf, glide, hiss, hzOf, shape, tone } from './sources';
import type { Play } from './voices';
import { ends, openAt } from './voicesLow';

/** The voices that are held, wide and in the room: brass and a sweep. */

/** Saws of old machines: none is quite in tune, and none stays where it is. */
export const brass: Play<'brass'> = (place, note, at, long, look) => {
  const { context } = place;
  const end = at + long;
  const { pitches, peak = 0.7, rise = note.ms * 0.35, fall, drive = 0 } = note;
  const times = pushOf(drive, look.driveMost);
  // More notes are a little louder, and not as many times as there are of them. Driven, all of
  // them together are never louder than the distortion lets one be.
  const share = drive > 0 ? 1.3 * eased(times) : 1 / Math.sqrt(pitches.length);
  const level = note.vel * look.brass * share;
  const gain = shape(
    ...([place, at, long, level, rise / 1000] as const),
    fall === undefined ? Math.min(0.6, long * 0.3) : fall / 1000,
  );
  const into = drive > 0 ? dirt(context, gain, times * 0.4, true) : gain;
  const [shut, open] = ends(note.open).map((share) => openAt(share, look));
  const mute = filter(context, into, 'lowpass', shut, 1.1);
  glide(mute.frequency, shut, open, at, at + long * peak);
  if (peak < 1 && open > shut) mute.frequency.exponentialRampToValueAtTime(shut * 1.2, end);
  const sides = context.createChannelMerger(2);
  sides.connect(mute);
  const { brassApart: apart, brassDrift: drift } = look;
  for (const pitch of pitches) {
    // One saw to each ear, and one in both.
    for (const [cents, ears] of [
      [-apart, [0]],
      [apart * 0.13, [0, 1]],
      [apart, [1]],
    ] as const) {
      const saw = context.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.value = hzOf(pitch);
      saw.detune.setValueAtTime(cents - drift * Math.sign(cents), at);
      saw.detune.linearRampToValueAtTime(cents + drift * 0.5, end);
      for (const ear of ears) saw.connect(sides, 0, ear);
      saw.start(at);
      saw.stop(end + 0.03);
      saw.onended = () => saw.disconnect();
    }
  }
};

/** A sweep's noise is heard in a band that moves with its tone, this many octaves over it. */
const OVER = 2;

export const sweep: Play<'sweep'> = (place, note, at, long, look) => {
  const { context, out } = place;
  const end = at + long;
  const { up, pitch, octaves = 2.5, noise = 0.6 } = note;
  const level = note.vel * look.sweep;
  const [low, high] = [hzOf(pitch), hzOf(pitch + octaves * 12)];
  const [from, to] = up ? [low, high] : [high, low];
  const gain = gainOf(context, out, 0);
  gain.gain.setValueAtTime(0, at);
  if (up) {
    // It grows to its very end, and is gone.
    glide(gain.gain, level * 0.01, level, at, end - 0.012);
    gain.gain.linearRampToValueAtTime(0, end);
  } else {
    gain.gain.linearRampToValueAtTime(level, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(level * 0.001, end);
    gain.gain.linearRampToValueAtTime(0, end + 0.01);
  }
  const band = filter(context, gainOf(context, gain, 1.6 * noise), 'bandpass', from, 0.8);
  const cap = context.sampleRate * 0.4;
  glide(band.frequency, Math.min(cap, from * 2 ** OVER), Math.min(cap, to * 2 ** OVER), at, end);
  hiss(place, band, at, end);
  const voice = gainOf(context, gain, 0.6 * (1 - noise));
  const { frequency } = tone(context, voice, 'sawtooth', from, at, end);
  glide(frequency, from, to, at, end);
};
