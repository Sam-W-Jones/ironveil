import { num } from './spec';

/** The launch from the ship: its words, its odd moments and its timing. tuning.ts takes it in, so it shows in the debug panel. */
export const launchSpec = {
  launch: {
    /** The chance that a launch is an odd one, once it may be... */
    oddChance: num(0.07, 0, 1, 0.01, ''),
    /** ...and how much more it is for each point of exposure the last mech carried when it was lost... */
    oddPerExposure: num(0.02, 0, 0.2, 0.005, ''),
    /** ...though never more than this. */
    oddMost: num(0.3, 0, 1, 0.01, ''),
    /** An odd launch is not heard until this many launches have been. */
    oddAfter: num(3, 0, 20, 1, ''),
    /** How long the picture is up before the first line. */
    leadMs: num(700, 0, 3000, 50, 'ms'),
    /** A line stays this long, and this much longer for each letter in it, so that it can be read. */
    lineBaseMs: num(650, 0, 3000, 50, 'ms'),
    lineLetterMs: num(24, 0, 100, 1, 'ms'),
    /** The pause between one line and the next. */
    gapMs: num(260, 0, 2000, 20, 'ms'),
    /** What the picture does after the last line has been read: the clamps, the hatch and the drop. */
    beatsMs: num(5000, 1500, 12000, 100, 'ms'),
    /** When, in those beats, each clamp lets go, and how long it takes. */
    clampLeftMs: num(250, 0, 3000, 50, 'ms'),
    clampRightMs: num(900, 0, 3000, 50, 'ms'),
    clampOpenMs: num(600, 100, 2000, 50, 'ms'),
    /** When the hatch begins to open, and how long it takes. */
    hatchAtMs: num(1600, 0, 4000, 50, 'ms'),
    hatchOpenMs: num(1200, 200, 3000, 50, 'ms'),
    /** The third shot cuts in this long before the hatch begins to open. */
    cutEarlyMs: num(150, 0, 1000, 50, 'ms'),
    /** When the hoist lets go of the mech, and how long its hook takes to open. */
    releaseAtMs: num(3000, 500, 8000, 50, 'ms'),
    hookMs: num(300, 50, 1000, 50, 'ms'),
    /** How far the mech sags when the hoist lets go of it, before it falls. */
    sag: num(0.14, 0, 1, 0.01, 'u'),
    /** How far the camera shakes when a clamp lets go, and how long it takes to settle. 0 for none. The shake begins a little after the clamp does. */
    shake: num(0.05, 0, 0.3, 0.01, 'u'),
    shakeMs: num(700, 100, 2000, 50, 'ms'),
    shakeLateMs: num(140, 0, 600, 10, 'ms'),
    /** How far the mech swings when the second clamp lets go, in radians, and how long it takes to settle. */
    swing: num(0.035, 0, 0.2, 0.005, 'rad'),
    swingMs: num(2600, 500, 6000, 100, 'ms'),
    /** How far the studio's own light is turned down, so that the bay is lit by its lamps. */
    studio: num(0.16, 0, 1, 0.01, ''),
    /** How much of the studio's reflections stay, for the metal to catch. */
    environment: num(0.45, 0, 1, 0.01, ''),
    /** The last of those goes to black over this time, as the run takes over. */
    fadeOutMs: num(400, 0, 2000, 50, 'ms'),
    /** A key or click this soon after the screen came up does not skip it, so that a press that chose the run does not also end its launch. */
    armMs: num(350, 0, 2000, 50, 'ms'),
    /** The longest gap between two drawn frames the launch counts: a window put in the background does not skip it. */
    mostFrameMs: num(500, 50, 2000, 50, 'ms'),
    /** How wide the camera sees, in degrees. */
    fov: num(30, 15, 60, 1, '°'),
    /** How far the camera drifts in the first shot, in model units a second. */
    drift: num(0.12, 0, 1, 0.01, 'u/s'),
    /** How much of each lamp's light is its own and does not flicker, and how far the rest wavers. */
    lampFlicker: num(0.06, 0, 0.5, 0.01, ''),
    /** How fast the mech falls once the cradle lets go, in model units a second squared, and how long it sags first. */
    fall: num(26, 4, 80, 1, 'u/s²'),
    sagMs: num(260, 0, 1000, 20, 'ms'),
    /** The radio's click before each line, and the hiss under it. */
    clickVolume: num(0.12, 0, 1, 0.01, ''),
    clickHz: num(1800, 200, 6000, 50, 'Hz'),
    hissVolume: num(0.025, 0, 0.3, 0.005, ''),
    hissHz: num(2600, 200, 8000, 100, 'Hz'),
    /** The thump of a clamp letting go, and the hatch's long scrape. */
    clampVolume: num(0.3, 0, 1, 0.01, ''),
    hatchVolume: num(0.22, 0, 1, 0.01, ''),
  },
};
