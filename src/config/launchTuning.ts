import { launchFallSpec } from './launchFallTuning';
import { launchLookSpec } from './launchLookTuning';
import { launchShotSpec } from './launchShotTuning';
import { launchSoundSpec } from './launchSoundTuning';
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
    /** The pause between one line and the next, in which nothing is said. How long a line stays is words.* (src/ui/wordsRule.ts). */
    gapMs: num(600, 0, 2000, 20, 'ms'),
    /** One beat, which the music keeps and every cut falls on. The whole launch goes faster or slower with it. */
    beatMs: num(476, 336, 900, 2, 'ms'),
    /** How many beats each shot takes. The mech comes down over the camera, and lands on the sled... */
    lowerBeats: num(4, 1, 10, 0.5, ''),
    standBeats: num(3, 1, 10, 0.5, ''),
    /** ...the clamps close on its feet, one and then the other, and an arm is tried and its eyes light... */
    clampsBeats: num(3, 2, 10, 0.5, ''),
    eyesBeats: num(4, 2, 10, 0.5, ''),
    /** ...and its vents open and then, far down the barrel, the outer doors. All of these go on for as long as there are words left. */
    doorsBeats: num(4, 3, 10, 0.5, ''),
    /** The rings light, from behind and then from in front... */
    railsBeats: num(4, 2, 10, 0.5, ''),
    braceBeats: num(3, 0.5, 6, 0.5, ''),
    /** The last of the words may run on for so many beats after the rings begin to light. */
    wordsOn: num(5, 0, 8, 0.5, ''),
    /** ...and everything holds its breath. */
    holdBeats: num(1, 0.5, 4, 0.5, ''),
    /** It is fired: past the camera, with it down the barrel, and out of the ship. */
    passBeats: num(2, 0.5, 4, 0.5, ''),
    rideBeats: num(3, 1, 8, 0.5, ''),
    outBeats: num(5.5, 1, 8, 0.5, ''),
    /** How many beats the ship lies there, seen from outside, before anything comes out of it. */
    muzzleAt: num(1.5, 0, 6, 0.5, ''),
    /** It falls: over the edge, down through the air, and out under the cloud. */
    overBeats: num(4.5, 3, 12, 0.5, ''),
    airBeats: num(4.5, 3, 12, 0.5, ''),
    underBeats: num(5.5, 4, 12, 0.5, ''),
    /** How many beats into the first of those it tips over... */
    tipAt: num(0.5, 0, 3, 0.5, ''),
    /** ...into the second the air begins to burn, and it goes into the cloud... */
    burnAt: num(0.5, 0, 4, 0.5, ''),
    cloudAt: num(3.5, 1, 8, 0.5, ''),
    /** ...and into the third it is out under it, and brakes. */
    clearAt: num(0.5, 0.5, 3, 0.5, ''),
    brakeAt: num(4.5, 1, 10, 0.5, ''),
    /** The picture comes up out of black over this time... */
    fadeInMs: num(420, 0, 3000, 20, 'ms'),
    /** ...and the last of the fall goes to black over this time, as the run takes over: 0 for a plain cut. */
    fadeOutMs: num(0, 0, 2000, 20, 'ms'),
    /** A key or click this soon after the screen came up does not skip it, so that a press that chose the run does not also end its launch. */
    armMs: num(350, 0, 2000, 50, 'ms'),
    /** The longest gap between two drawn frames the launch counts: a window put in the background does not skip it. */
    mostFrameMs: num(500, 50, 2000, 50, 'ms'),
    /** The radio's click before each line, and the hiss under it. */
    clickVolume: num(0.12, 0, 1, 0.01, ''),
    clickHz: num(1800, 200, 6000, 50, 'Hz'),
    hissVolume: num(0.04, 0, 0.3, 0.005, ''),
    hissHz: num(2600, 200, 8000, 100, 'Hz'),
  },
  ...launchLookSpec,
  ...launchFallSpec,
  ...launchShotSpec,
  ...launchSoundSpec,
};
