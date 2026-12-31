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
    /** A line stays this long, and this much longer for each letter in it, so that it can be read. */
    lineBaseMs: num(650, 0, 3000, 50, 'ms'),
    lineLetterMs: num(24, 0, 100, 1, 'ms'),
    /** The pause between one line and the next. */
    gapMs: num(260, 0, 2000, 20, 'ms'),
    /** One beat, which the music keeps and every cut falls on. The whole launch goes faster or slower with it. */
    beatMs: num(476, 336, 900, 2, 'ms'),
    /** How many beats each shot takes. The mech comes down over the camera, and lands on the sled... */
    lowerBeats: num(3, 1, 10, 0.5, ''),
    standBeats: num(2, 1, 10, 0.5, ''),
    /** ...then a beat for each clamp, and for each of four close looks: eyes, arm, vents, number. */
    closeBeats: num(1, 0.5, 3, 0.5, ''),
    /** The barrel from behind, as the outer doors part. This, and the first two, wait for the last of the words. */
    doorsBeats: num(3, 1, 10, 0.5, ''),
    /** The rings light, from behind and then from in front... */
    railsBeats: num(4, 2, 10, 0.5, ''),
    braceBeats: num(1, 0.5, 4, 0.5, ''),
    /** ...and everything holds its breath. */
    holdBeats: num(1, 0.5, 4, 0.5, ''),
    /** It is fired: past the camera, with it down the barrel, out of the ship, the pose, and the dive. */
    passBeats: num(1, 0.5, 4, 0.5, ''),
    rideBeats: num(3, 1, 8, 0.5, ''),
    outBeats: num(2.5, 1, 8, 0.5, ''),
    poseBeats: num(5, 2, 12, 0.5, ''),
    diveBeats: num(2.5, 1, 8, 0.5, ''),
    /** How many beats after the dive's cut it takes to turn over: a slower turn smears its jets over more frames, which is easier on the eye. */
    flipBeats: num(1.95, 0.5, 3, 0.05, ''),
    /** The picture comes up out of black over this time... */
    fadeInMs: num(420, 0, 3000, 20, 'ms'),
    /** ...and the last of the dive goes to black over this time, as the run takes over. */
    fadeOutMs: num(320, 0, 2000, 20, 'ms'),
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
  ...launchShotSpec,
  ...launchSoundSpec,
};
