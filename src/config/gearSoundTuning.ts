import { sound } from './soundTuning';
import type { SpecGroups } from './spec';

/**
 * The sounds of the moments of your heads and back parts (Phase 12): what
 * src/sim/gear.ts calls flares. tuning.ts takes these in, so they show in the
 * debug panel with the rest.
 */
export const gearSoundSpec = {
  /** A round leaving a rack: a rush of air with a note under it. */
  launchSound: sound(0.24, 330, 300, 0.45, 0.85),
  /** A rack full again, or a bank with no room left. */
  loadedSound: sound(0.24, 520, 130, 1.4, 0.2),
  /** A bank letting go of everything it held. */
  bankSound: sound(0.55, 170, 700, 0.25, 0.4),
  freezeSound: sound(0.3, 1500, 420, 0.5, 0.25),
  /** An enemy's work undone as it began. */
  jamSound: sound(0.26, 760, 180, 0.35, 0.5),
  coldSound: sound(0.14, 1250, 220, 0.6, 0.2),
  /** Scrap picked up, and a part made known. */
  pickupSound: sound(0.18, 880, 130, 1.5, 0),
  assaySound: sound(0.3, 440, 420, 1.5, 0),
  /** Fins let go of their edges, and the floor pulled along behind a dash. */
  bladesSound: sound(0.26, 900, 240, 0.4, 0.55),
  dragSound: sound(0.4, 90, 480, 1.8, 0.6),
  riposteSound: sound(0.42, 380, 360, 0.3, 0.6),
  reprisalSound: sound(0.3, 700, 160, 0.5, 0.35),
  bloomSound: sound(0.45, 100, 620, 0.4, 0.9),
  whiteHeatSound: sound(0.24, 300, 460, 1.9, 0.25),
  /** What a head knows going from one thing to the next. */
  relaySound: sound(0.16, 1000, 110, 1.6, 0),
  followSound: sound(0.1, 1350, 70, 1.3, 0),
  /** Bullets wiped away round you, and the tick of one a drone or a dome takes. */
  wipeSound: sound(0.3, 620, 340, 0.3, 0.5),
  eatSound: sound(0.09, 1200, 60, 0.6, 0.4),
  sentSound: sound(0.28, 240, 340, 1.7, 0.4),
  builtSound: sound(0.18, 480, 200, 1.35, 0.1),
  /** Two muzzles on one enemy at once. */
  bothSound: sound(0.26, 520, 150, 0.6, 0.35),
  throwSound: sound(0.26, 420, 240, 1.3, 0.65),
  catchSound: sound(0.26, 300, 120, 0.7, 0.45),
  /** A charge going into a blade. */
  edgeSound: sound(0.32, 260, 300, 1.6, 0.5),
  hotStartSound: sound(0.24, 200, 260, 1.8, 0.3),
  /** Jets taking you off the floor, and setting you down. */
  riseSound: sound(0.36, 130, 460, 1.5, 0.9),
  settleSound: sound(0.36, 90, 220, 0.5, 0.8),
} satisfies SpecGroups;
