import type { Tuning } from '../config/tuning';
import type { Effect, EffectCue } from './effects';
import { filter, hiss, shape, tone, type Desk } from './voices';

type Look = Tuning['launchSound'];
type Make = (desk: Desk, at: number, long: number, look: Look, share: number) => void;

/** A blow on something heavy: a thump that sinks, `hz` at its lowest. */
function thump(desk: Desk, at: number, long: number, hz: number, level: number): void {
  const gain = shape(desk, at, long, level, 0.004, long * 0.96);
  tone(desk.context, gain, 'sine', hz * 2.4, at, at + long).frequency.exponentialRampToValueAtTime(
    hz,
    at + long * 0.4,
  );
}

/** Struck metal: notes that do not belong together, dying at their own speeds. */
function clang(desk: Desk, at: number, hz: number, level: number, long: number): void {
  [1, 1.62, 2.41, 3.37, 5.13].forEach((times, i) => {
    const rings = long / (1 + i * 0.6);
    const gain = shape(desk, at, rings, level / (1 + i * 0.7), 0.002, rings * 0.98);
    tone(desk.context, gain, i % 2 ? 'square' : 'triangle', hz * times, at, at + rings);
  });
}

/** Noise through a filter that moves from one pitch to another. */
function gust(
  desk: Desk,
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
  desk: Desk,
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

const lock =
  (hz: number, times: number): Make =>
  (desk, at, _long, look) => {
    const level = look.lock * times;
    // It runs home, strikes, and lets the air out of its rams.
    gust(desk, at - 0.1, 0.1, level * 0.22, 'bandpass', 700, 1700, { rise: 0.06, fall: 0.02 });
    thump(desk, at, 0.42, 46, level);
    clang(desk, at, hz, level * 0.24, 0.5);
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
    clang(desk, at, 118, look.land * 0.14, 0.8);
    gust(desk, at, 0.6, look.land * 0.5, 'lowpass', 1500, 120);
  },
  lock: lock(172, 1),
  echo: lock(147, 0.35),
  wake: (desk, at, _long, look) => {
    for (const [late, hz] of [
      [0, 660],
      [0.15, 880],
    ] as const) {
      tone(
        desk.context,
        shape(desk, at + late, 0.2, look.wake * 0.5, 0.004, 0.18),
        'triangle',
        hz,
        at + late,
        at + late + 0.2,
      );
    }
    motor(desk, at, 0.5, look.wake * 0.7, 58, 116, 500, 0.1, 0.25);
  },
  servo: (desk, at, long, look) => {
    motor(desk, at, long, look.wake * 0.7, 105, 190, 1300, 0.03, 0.05);
    clang(desk, at + long - 0.02, 240, look.wake * 0.35, 0.22);
    thump(desk, at + long - 0.02, 0.2, 60, look.wake);
  },
  vent: (desk, at, long, look) => {
    clang(desk, at, 210, look.vent * 0.2, 0.2);
    gust(desk, at, long, look.vent * 0.6, 'bandpass', 2600, 500, { rise: 0.012 });
    gust(desk, at + 0.04, long + 0.5, look.vent, 'lowpass', 520, 130, { rise: 0.03 });
  },
  doors: (desk, at, long, look) => {
    motor(desk, at, long, look.doors, 36, 50, 260, 0.2, 0.3);
    gust(desk, at, long, look.doors * 0.8, 'bandpass', 180, 430, { rise: 0.25, fall: 0.4, q: 1.6 });
    thump(desk, at + long - 0.05, 0.5, 38, look.doors * 1.6);
  },
  ring: (desk, at, long, look, share) => {
    const hz = look.whineHz * 2 ** (look.whineClimb * share);
    // Each step of the whine runs a little into the next, so that it climbs without a gap.
    const rings = long + 0.09;
    const gain = shape(desk, at, rings, look.whine * (0.4 + 0.6 * share), 0.03, 0.08);
    tone(desk.context, gain, 'sawtooth', hz, at, at + rings);
    tone(desk.context, gain, 'sine', hz * 2.005, at, at + rings);
    thump(desk, at, 0.24, 52 + 26 * share, look.ring * (0.7 + 0.3 * share));
    gust(desk, at, 0.09, look.ring * 0.5, 'bandpass', 1800 + 2200 * share, 1200, {
      rise: 0.001,
      q: 1.2,
    });
  },
  shot: (desk, at, long, look) => {
    gust(desk, at, 0.07, look.crack, 'highpass', 900, 300, { rise: 0.0008, fall: 0.065 });
    gust(desk, at, 0.9, look.crack * 0.9, 'lowpass', 7000, 140, { rise: 0.001 });
    clang(desk, at, 74, look.crack * 0.2, 1.4);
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
    gust(desk, at, long, look.ride * 0.4, 'bandpass', 2300, 3600, { rise: 0.2, fall: 0.03, q: 5 });
    motor(desk, at, long, look.ride * 0.8, 74, 148, 700, 0.1, 0.03);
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
    motor(desk, at, long, look.engines, 52, 47, 190, 0.5, 0.5);
    gust(desk, at, long, look.engines * 0.5, 'lowpass', 260, 200, { rise: 0.6, fall: 0.6 });
    gust(desk, at, long, look.engines * 0.05, 'highpass', 5200, 6400, { rise: 1, fall: 0.8 });
  },
  open: (desk, at, long, look) => {
    clang(desk, at, 196, look.open * 0.12, 0.3);
    gust(desk, at, long, look.open * 0.9, 'lowpass', 1300, 160, { rise: 0.03 });
    thump(desk, at, 0.5, 40, look.open);
  },
  dive: (desk, at, long, look) => {
    motor(desk, at, long, look.engines * 1.8, 96, 30, 420, 0.3, 0.35);
    gust(desk, at, long, look.engines * 1.5, 'bandpass', 900, 160, {
      rise: 0.35,
      fall: 0.5,
      q: 0.9,
    });
  },
};

/** Makes one sound, `at` in seconds on the audio clock. */
export function playEffect(
  desk: Desk,
  { what, ms, share = 0 }: EffectCue,
  at: number,
  look: Look,
): void {
  if (what !== 'hush') MAKE[what](desk, at, ms / 1000, look, share);
}
