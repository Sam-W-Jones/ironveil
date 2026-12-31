import { dirt, eased, pushOf } from './desk';
import { filter, gainOf, glide, hiss, hzOf, shape, tone } from './sources';
import type { Play } from './voices';
import { ends, openAt } from './voicesLow';

/** The voices that are held, wide and in the room: brass, a pad, a lead and a sweep. */

/** Saws of old machines: none is quite in tune, and none stays where it is. */
export const brass: Play<'brass'> = (place, note, at, long, look) => {
  const { context } = place;
  const end = at + long;
  const { pitches, peak = 0.7, rise = note.ms * 0.35, drive = 0 } = note;
  const times = pushOf(drive, look.driveMost);
  // More notes are a little louder, and not as many times as there are of them. Driven, all of
  // them together are never louder than the distortion lets one be.
  const share = drive > 0 ? 1.3 * eased(times) : 1 / Math.sqrt(pitches.length);
  const level = note.vel * look.brass * share;
  const gain = shape(place, at, long, level, rise / 1000, Math.min(0.6, long * 0.3));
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

/**
 * Pulse waves whose width moves, as a saw less the same saw a moment later: the moment is what
 * moves, the other way in each ear.
 */
export const pad: Play<'pad'> = (place, note, at, long, look) => {
  const { context } = place;
  const end = at + long;
  const { pitches, rise = note.ms * 0.3 } = note;
  const level = (note.vel * look.pad) / Math.sqrt(pitches.length);
  const gain = shape(place, at, long, level, rise / 1000, Math.min(0.8, long * 0.35));
  const [shut, open] = ends(note.open).map((share) => openAt(share, look));
  const mute = filter(context, gain, 'lowpass', shut, 0.9);
  glide(mute.frequency, shut, open, at, end);
  const saws = gainOf(context, mute, 0.5);
  const later = context.createGain();
  later.gain.value = -0.5;
  const sides = context.createChannelMerger(2);
  sides.connect(mute);
  const wave = 1 / hzOf(Math.min(...pitches));
  const sway = context.createOscillator();
  sway.frequency.value = look.padRate;
  for (const [ear, way] of [
    [0, 1],
    [1, -1],
  ] as const) {
    const delay = context.createDelay(0.1);
    delay.delayTime.value = wave * 0.5;
    later.connect(delay).connect(sides, 0, ear);
    const depth = context.createGain();
    depth.gain.value = wave * 0.36 * way;
    sway.connect(depth).connect(delay.delayTime);
  }
  sway.start(at);
  sway.stop(end + 0.03);
  sway.onended = () => sway.disconnect();
  for (const pitch of pitches) tone(context, saws, 'sawtooth', hzOf(pitch), at, end).connect(later);
};

export const lead: Play<'lead'> = (place, note, at, long, look) => {
  const { context } = place;
  const end = at + long;
  const times = pushOf(note.drive ?? 0.35, look.driveMost);
  const level = note.vel * look.lead * eased(times);
  const gain = shape(place, at, long, level, 0.018, Math.min(0.7, long * 0.3));
  const into = dirt(context, gain, times * 0.45, true);
  const [shut, open] = ends(note.open).map((share) => openAt(share, look));
  const mute = filter(context, into, 'lowpass', shut, 1.6);
  glide(mute.frequency, shut, open, at, end);
  // It begins to sway once a note is held, and not before.
  const sway = context.createGain();
  sway.gain.setValueAtTime(0, at);
  sway.gain.linearRampToValueAtTime(0, at + Math.min(0.3, long / 3));
  sway.gain.linearRampToValueAtTime(look.leadSway, end);
  tone(context, sway, 'sine', 4.7, at, end);
  const slip = look.leadGlideMs / 1000;
  for (const [type, octave, cents] of [
    ['sawtooth', 1, -7],
    ['sawtooth', 1, 7],
    ['triangle', 0.5, 0],
  ] as const) {
    const first = hzOf(note.line[0]![1]) * octave;
    const { frequency, detune } = tone(context, mute, type, first, at, end, cents);
    sway.connect(detune);
    for (const [after, pitch] of note.line.slice(1)) {
      frequency.setTargetAtTime(hzOf(pitch) * octave, at + after / 1000, slip / 3);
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
