import type { Tuning } from '../config/tuning';
import type { Effect, EffectCue } from './effects';
import { filter, gainOf, glide, hiss, shape, struck, tone, type Outlet } from './sources';
import { RINGS } from './timeline';

/**
 * How the launch's own sounds are made: weight, metal, air and current. None of them has a tune,
 * and none climbs: what grows gets rougher, as the music has the only notes.
 */

type Look = Tuning['launchSound'];
type Make = (desk: Outlet, at: number, long: number, look: Look, share: number) => void;

/** A blow on something heavy: a thump that sinks, `hz` at its lowest. */
function thump(desk: Outlet, at: number, long: number, hz: number, level: number): void {
  const gain = shape(desk, at, long, level, 0.004, long * 0.96);
  tone(desk.context, gain, 'sine', hz * 2.4, at, at + long).frequency.exponentialRampToValueAtTime(
    hz,
    at + long * 0.4,
  );
}

/** Noise through a filter that moves from one pitch to another. */
function gust(
  desk: Outlet,
  at: number,
  long: number,
  level: number,
  type: BiquadFilterType,
  from: number,
  to: number,
  { rise = 0.01, fall = long * 0.8, q = 0.7 } = {},
): void {
  const gain = shape(desk, at, long, level, rise, fall);
  const band = filter(desk.context, gain, type, from, q);
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + long);
  hiss(desk, band, at, at + long);
}

/** A motor or a flame: a low saw behind a filter. */
function motor(
  desk: Outlet,
  at: number,
  long: number,
  level: number,
  from: number,
  to: number,
  muffle: number,
  rise: number,
  fall: number,
): void {
  const gain = shape(desk, at, long, level, rise, fall);
  const mute = filter(desk.context, gain, 'lowpass', muffle);
  for (const cents of [-11, 9]) {
    tone(
      desk.context,
      mute,
      'sawtooth',
      from,
      at,
      at + long,
      cents,
    ).frequency.linearRampToValueAtTime(to, at + long);
  }
}

/** Current through something that is not quite in contact: a low buzz that flutters `times` a second until it holds. */
function current(
  desk: Outlet,
  at: number,
  long: number,
  level: number,
  hz: number,
  shut: number,
  open: number,
  times: number,
): void {
  const { context } = desk;
  const gain = shape(desk, at, long, level, 0.004, long * 0.5);
  const contact = gainOf(context, gain, 0.5);
  const loose = context.createGain();
  loose.gain.setValueAtTime(0.5, at);
  loose.gain.linearRampToValueAtTime(0, at + long * 0.6);
  loose.connect(contact.gain);
  tone(context, loose, 'square', times, at, at + long);
  const mute = filter(context, contact, 'lowpass', shut, 2);
  glide(mute.frequency, shut, open, at, at + long * 0.5);
  for (const [octave, cents] of [
    [1, 0],
    [2, 14],
  ] as const)
    tone(context, mute, 'sawtooth', hz * octave, at, at + long, cents);
}

const lock =
  (hz: number, times: number): Make =>
  (desk, at, _long, look) => {
    const level = look.lock * times;
    // It runs home, strikes, and lets the air out of its rams.
    gust(desk, at - 0.1, 0.1, level * 0.22, 'bandpass', 700, 1700, { rise: 0.06, fall: 0.02 });
    thump(desk, at, 0.42, 44, level);
    struck(desk, at, 0.42, hz, level * 0.45, 1.83, look.metal);
    gust(desk, at, 0.05, level * 0.8, 'highpass', 1400, 2600, { rise: 0.001, fall: 0.045 });
    gust(desk, at + 0.1, 0.52, level * 0.16, 'highpass', 2600, 4200, { rise: 0.03, fall: 0.45 });
  };

/** How each sound is made. Times are in seconds on the audio clock. */
const MAKE: Readonly<Record<Exclude<Effect, 'hush'>, Make>> = {
  hoist: (desk, at, long, look) => {
    motor(desk, at, long, look.hoist, 62, 44, 340, 0.25, 0.12);
    gust(desk, at, long, look.hoist * 0.5, 'bandpass', 520, 380, { rise: 0.3, fall: 0.1, q: 3 });
  },
  land: (desk, at, _long, look) => {
    thump(desk, at, 0.8, 34, look.land);
    struck(desk, at, 0.9, 61, look.land * 0.3, 1.73, look.metal);
    gust(desk, at, 0.6, look.land * 0.5, 'lowpass', 1500, 120);
  },
  lock: lock(97, 1),
  echo: lock(83, 0.35),
  wake: (desk, at, _long, look) => {
    // A relay falls, and its lamps take the current.
    struck(desk, at, 0.12, 131, look.wake * 0.7, 2.23, look.metal);
    gust(desk, at, 0.03, look.wake * 0.9, 'highpass', 2600, 1800, { rise: 0.001, fall: 0.028 });
    current(desk, at + 0.02, 0.5, look.wake * 1.5, look.humHz * 2, 180, 1100, 31);
  },
  servo: (desk, at, long, look) => {
    motor(desk, at, long, look.wake * 0.9, 74, 88, 950, 0.03, 0.05);
    struck(desk, at + long - 0.02, 0.2, 113, look.wake * 0.7, 1.83, look.metal);
    thump(desk, at + long - 0.02, 0.2, 60, look.wake);
  },
  vent: (desk, at, long, look) => {
    struck(desk, at, 0.17, 104, look.vent * 0.4, 2.23, look.metal);
    gust(desk, at, long, look.vent * 0.6, 'bandpass', 2600, 500, { rise: 0.012 });
    gust(desk, at + 0.04, long + 0.5, look.vent, 'lowpass', 520, 130, { rise: 0.03 });
  },
  doors: (desk, at, long, look) => {
    motor(desk, at, long, look.doors, 37, 41, 280, 0.2, 0.3);
    gust(desk, at, long, look.doors * 0.8, 'bandpass', 180, 430, { rise: 0.25, fall: 0.4, q: 1.6 });
    thump(desk, at + long - 0.05, 0.5, 38, look.doors * 1.6);
  },
  ring: (desk, at, long, look, share) => {
    const { context } = desk;
    // The current runs a little into the next ring's, so that it has no gap, and rasps more with each.
    const runs = long + 0.09;
    const gain = shape(desk, at, runs, look.hum * (0.45 + 0.55 * share), 0.03, 0.08);
    const { humHz: hz, humShut: shut, humOpen: open } = look;
    const mute = filter(context, gain, 'lowpass', shut * (open / shut) ** share, 3);
    tone(context, mute, 'sawtooth', hz, at, at + runs);
    tone(context, mute, 'sawtooth', hz * 2, at, at + runs, 11);
    // Two contactors, one on each side of the barrel, turn and turn about.
    const other = Math.round(share * (RINGS - 1)) % 2 === 1;
    const rings = Math.min(0.26, long + 0.05);
    struck(desk, at, rings, other ? 67 : 89, look.ring * 0.75, other ? 2.23 : 1.61, look.metal);
    thump(desk, at, rings, 44, look.ring * (0.7 + 0.3 * share));
    gust(desk, at, 0.05, look.ring * 0.55, 'bandpass', other ? 1500 : 2300, 700, { rise: 0.001 });
  },
  shot: (desk, at, long, look) => {
    gust(desk, at, 0.07, look.crack, 'highpass', 900, 300, { rise: 0.0008, fall: 0.065 });
    gust(desk, at, 0.9, look.crack * 0.9, 'lowpass', 7000, 140, { rise: 0.001 });
    struck(desk, at, 1.5, 41, look.crack * 0.4, 2.71, look.metal * 1.6);
    thump(desk, at, long, 27, look.body);
    gust(desk, at + 0.02, long, look.body * 0.7, 'lowpass', 420, 60, { rise: 0.02 });
  },
  pass: (desk, at, long, look) => {
    gust(desk, at + 0.03, long * 0.45, look.pass, 'bandpass', 500, 2600, {
      rise: long * 0.4,
      fall: 0.02,
      q: 1.1,
    });
    gust(desk, at + long * 0.45, long * 0.7, look.pass, 'bandpass', 2000, 240, {
      rise: 0.012,
      q: 1.1,
    });
  },
  ride: (desk, at, long, look) => {
    gust(desk, at, long, look.ride * 1.5, 'lowpass', 500, 1500, { rise: 0.12, fall: 0.03 });
    gust(desk, at, long, look.ride * 0.5, 'bandpass', 900, 1700, { rise: 0.2, fall: 0.03, q: 1.6 });
    motor(desk, at, long, look.ride * 0.9, 55, 73, 620, 0.1, 0.03);
  },
  muzzle: (desk, at, _long, look) => {
    thump(desk, at, 0.8, 30, look.muzzle);
    gust(desk, at, 0.8, look.muzzle * 0.7, 'lowpass', 340, 70);
  },
  by: (desk, at, _long, look) => {
    gust(desk, at - 0.24, 0.26, look.pass * 0.5, 'bandpass', 260, 1100, {
      rise: 0.24,
      fall: 0.015,
      q: 1,
    });
    gust(desk, at + 0.01, 0.6, look.pass * 0.5, 'bandpass', 900, 150, { rise: 0.012, q: 1 });
  },
  // There is next to no air: what is left is heard through its own frame.
  engines: (desk, at, long, look) => {
    motor(desk, at, long, look.engines * 1.1, 39, 36.7, 230, 0.5, 0.5);
    gust(desk, at, long, look.engines * 0.5, 'lowpass', 260, 200, { rise: 0.6, fall: 0.6 });
    gust(desk, at, long, look.engines * 0.05, 'highpass', 5200, 6400, { rise: 1, fall: 0.8 });
  },
  wind: (desk, at, long, look) => {
    gust(desk, at, long, look.wind, 'lowpass', 90, 420, { rise: long * 0.8, fall: long * 0.18 });
    gust(desk, at, long, look.wind * 0.4, 'bandpass', 240, 700, {
      rise: long * 0.8,
      fall: long * 0.18,
      q: 1.8,
    });
  },
  // Air that burns: a roar with no edge to it that flutters like a flame, and a plate that shakes in it.
  burn: (desk, at, long, look) => {
    const { context } = desk;
    const torn = gainOf(context, desk.out, 0.72);
    for (const [hz, deep] of [
      [13, 0.16],
      [31, 0.12],
    ] as const)
      tone(context, gainOf(context, torn.gain, deep), 'sine', hz, at, at + long);
    const fire = { ...desk, out: torn };
    gust(fire, at, long, look.burn * 1.5, 'lowpass', 160, 760, { rise: long * 0.6, fall: 0.05 });
    gust(fire, at, long, look.burn * 0.7, 'bandpass', 420, 1500, {
      rise: long * 0.75,
      fall: 0.05,
      q: 0.9,
    });
    motor(fire, at, long, look.burn * 0.5, 41, 37, 420, long * 0.5, 0.05);
  },
  // It goes in with a soft blow, and then there is only something close and thick going by.
  cloud: (desk, at, long, look) => {
    thump(desk, at, 0.5, 34, look.cloud * 1.4);
    gust(desk, at, 0.35, look.cloud, 'lowpass', 900, 150, { rise: 0.015 });
    gust(desk, at, long, look.cloud, 'lowpass', 210, 330, { rise: 0.1, fall: 0.03 });
    gust(desk, at, long, look.cloud * 0.35, 'bandpass', 520, 420, {
      rise: 0.3,
      fall: 0.05,
      q: 2.5,
    });
  },
  rush: (desk, at, long, look) => {
    gust(desk, at, 0.5, look.wind * 0.8, 'lowpass', 2600, 500, { rise: 0.012 });
    gust(desk, at, long, look.wind, 'lowpass', 520, 1300, { rise: 0.12, fall: 1 });
    gust(desk, at, long, look.wind * 0.4, 'bandpass', 700, 1700, { rise: 0.3, fall: 1, q: 1.6 });
  },
  brake: (desk, at, long, look) => {
    struck(desk, at, 0.4, 82, look.brake * 0.3, 1.83, look.metal);
    thump(desk, at, 0.5, 40, look.brake);
    motor(desk, at, long, look.brake * 0.4, 55, 41, 520, 0.05, 1);
    gust(desk, at, long, look.brake * 0.9, 'lowpass', 1300, 420, { rise: 0.03, fall: 1 });
  },
};

/** Makes one sound, `at` in seconds on the audio clock. */
export function playEffect(
  desk: Outlet,
  { what, ms, share = 0 }: EffectCue,
  at: number,
  look: Look,
): void {
  if (what !== 'hush') MAKE[what](desk, at, ms / 1000, look, share);
}
