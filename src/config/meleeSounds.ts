import { sound } from './soundTuning';

/** The sounds of close fighting. A swing or a shot is the arm's own sound, in parts.json: these are what comes of it. */
export const meleeSounds = {
  /** A segment of guard closing round you: it rises, as the aegis does, but short. */
  guardSound: sound(0.26, 560, 180, 1.5, 0.05),
  /** A hit breaking one: brittle, and well over the sound of a hit on you. */
  guardBreakSound: sound(0.42, 1300, 220, 0.3, 0.6),
  /** A pile driver going home. */
  pileSound: sound(0.55, 90, 300, 0.25, 0.75),
  /** An enemy thrown against something hard. */
  slamSound: sound(0.45, 80, 260, 0.4, 0.9),
  /** A maul coming down. */
  maulSound: sound(0.6, 60, 520, 0.4, 0.65),
  /** A thrown weight bursting. */
  burstSound: sound(0.45, 90, 420, 0.3, 0.9),
  /** A hook biting into something, what it brought together being struck, and a slingshot's launch. */
  biteSound: sound(0.28, 760, 90, 0.5, 0.45),
  strikeSound: sound(0.38, 140, 160, 0.4, 0.7),
  slingSound: sound(0.3, 320, 260, 1.8, 0.3),
  /** You rushing at an enemy, and the pack coming ready again at once. */
  packRushSound: sound(0.36, 130, 420, 1.9, 0.8),
  rushBackSound: sound(0.26, 440, 240, 1.7, 0.05),
};
