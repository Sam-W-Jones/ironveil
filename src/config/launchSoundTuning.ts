import { num } from './spec';

/** The sounds of the launch and its own piece of music. launchTuning.ts takes it in. */
export const launchSoundSpec = {
  launchSound: {
    /** All of the launch's sounds together, under the effects' volume. */
    volume: num(0.55, 0, 2, 0.05, ''),
    /** Each by itself: the hoist and the landing, the clamps, the small close sounds, and the outer doors. */
    hoist: num(0.13, 0, 1, 0.01, ''),
    land: num(0.5, 0, 1, 0.01, ''),
    lock: num(0.42, 0, 1, 0.01, ''),
    wake: num(0.14, 0, 1, 0.01, ''),
    vent: num(0.26, 0, 1, 0.01, ''),
    doors: num(0.18, 0, 1, 0.01, ''),
    /** The rails: the whine, which climbs a step with each ring, and the thump of each as it catches. */
    whine: num(0.05, 0, 0.5, 0.005, ''),
    ring: num(0.17, 0, 1, 0.01, ''),
    /** What the whine starts at, and how far it has climbed by the last ring, in octaves. */
    whineHz: num(116, 40, 600, 1, 'Hz'),
    whineClimb: num(3.2, 0.5, 5, 0.1, 'oct'),
    /** How much is left of everything in the breath before the shot. */
    hush: num(0.03, 0, 1, 0.01, ''),
    /** The shot: its crack, and the long low body under it. */
    crack: num(0.56, 0, 1.5, 0.01, ''),
    body: num(0.85, 0, 1.5, 0.01, ''),
    /** It goes past; the roar of the ride; the thump as it leaves, thin and far off; and the engines, outside. */
    pass: num(0.42, 0, 1.5, 0.01, ''),
    ride: num(0.2, 0, 1, 0.01, ''),
    muzzle: num(0.34, 0, 1, 0.01, ''),
    engines: num(0.1, 0, 1, 0.01, ''),
    open: num(0.3, 0, 1, 0.01, ''),
  },
  launchMusic: {
    /** The whole piece, under the music's own volume. */
    volume: num(0.95, 0, 6, 0.05, ''),
    /** Each voice: the drum under the locks, the low held notes, the run that climbs with the rings... */
    drum: num(0.75, 0, 2, 0.01, ''),
    low: num(0.34, 0, 2, 0.01, ''),
    run: num(0.4, 0, 2, 0.01, ''),
    /** ...the full chords from the shot on, and the theme of the pose. */
    chord: num(0.17, 0, 2, 0.01, ''),
    theme: num(0.58, 0, 2, 0.01, ''),
    /** How much of it rings in a large space, and for how long. */
    room: num(0.32, 0, 1, 0.01, ''),
    roomS: num(2.4, 0.2, 6, 0.1, 's'),
    /** Sounds and notes are made this far ahead on the audio clock. */
    aheadMs: num(140, 30, 600, 10, 'ms'),
    /** How long it all takes to die away when the launch is skipped. */
    stopMs: num(180, 20, 1000, 10, 'ms'),
  },
};
