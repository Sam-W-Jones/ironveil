import { sound } from './soundTuning';

/** The sounds of the strange parts of Phase 12, each for the one moment of its own that part has. tuning.ts takes these in. */
export const strangeSoundSpec = {
  /** The room all but stopping because you did: a clock run down... */
  holdSound: sound(0.32, 190, 520, 0.25, 0.05),
  /** ...and going on again. */
  goOnSound: sound(0.2, 100, 300, 1.7, 0.1),
  /** Heat let out by a near miss, over the tick every near miss makes. */
  coolingSound: sound(0.14, 1500, 170, 0.3, 0.95),
  /** Something you ran into at speed. */
  speedRamSound: sound(0.42, 90, 280, 0.45, 0.75),
  /** A dash that goes back to its mark: a sheet snapped shut. */
  foldSound: sound(0.32, 820, 150, 0.25, 0.7),
  /** One of the shots that circled you going off, with the trigger free: several a second. */
  letFlySound: sound(0.14, 420, 130, 1.7, 0.3),
  /** A blow of a hand of its own as it lands. */
  blowSound: sound(0.45, 70, 260, 0.45, 0.6),
  /** What a point has drawn in, let go of. */
  openSound: sound(0.5, 60, 560, 1.8, 0.7),
  /** A head taking a bullet in, and giving one back. */
  gulpSound: sound(0.15, 300, 110, 1.7, 0.25),
  giveBackSound: sound(0.18, 700, 90, 0.45, 0.25),
  /** You and an enemy in each other's places. */
  swapSound: sound(0.36, 420, 380, 0.5, 0.05),
};
