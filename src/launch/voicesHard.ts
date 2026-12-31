import { filter, gainOf, hiss, hzOf, shape, struck, tone } from './sources';
import type { Play } from './voices';

/** The voices that strike: a kick, a snare, a hat and a piece of metal. */

export const kick: Play<'kick'> = (place, note, at, long, look) => {
  const { context, desk } = place;
  const hz = note.pitch === undefined ? look.kickHz : hzOf(note.pitch);
  const skin = shape(place, at, long, note.vel * look.kick, 0.001, long * 0.85);
  const { frequency } = tone(context, skin, 'sine', hz * look.kickFall, at, at + long);
  frequency.exponentialRampToValueAtTime(hz, at + Math.min(long * 0.8, look.kickFallMs / 1000));
  const click = note.vel * look.kickClick * (note.click ?? 1);
  if (click > 0) {
    const slap = filter(context, shape(place, at, 0.012, click, 0.0005, 0.0115), 'highpass', 2400);
    hiss(place, slap, at, at + 0.012);
  }
  desk.dip(at, note.vel * (note.dip ?? 1));
};

export const snare: Play<'snare'> = (place, note, at, long, look) => {
  const { context, desk, out } = place;
  const both = gainOf(context, out, note.vel * look.snare);
  both.connect(gainOf(context, desk.gate, note.gate ?? 1));
  const into = { ...place, out: both };
  const skin = shape(into, at, long * 0.85, 0.8, 0.001, long * 0.84);
  const { frequency } = tone(context, skin, 'triangle', look.snareHz * 2.2, at, at + long * 0.85);
  frequency.exponentialRampToValueAtTime(look.snareHz, at + 0.035);
  const wires = shape(into, at, long, 1.3, 0.001, long * 0.95);
  hiss(place, filter(context, wires, 'bandpass', look.snareWires, 0.6), at, at + long);
};

export const hat: Play<'hat'> = (place, note, at, long, look) => {
  const { context, desk } = place;
  const gain = shape(place, at, long, note.vel * look.hat, 0.0008, long * 0.96);
  const thin = filter(context, gain, 'highpass', look.hatHz, 0.9);
  hiss({ context, noise: desk.tin }, thin, at, at + long);
};

export const metal: Play<'metal'> = (place, note, at, long, look) => {
  const { pitch, ratio = look.metalRatio, index = look.metalIndex, vel } = note;
  struck(place, at, long, hzOf(pitch), vel * look.metal, ratio, index);
};
