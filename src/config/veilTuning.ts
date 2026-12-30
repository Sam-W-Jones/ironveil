import { color, num } from './spec';

/**
 * The rules of exposure, for tuning.ts to take in: how the phantoms it brings
 * come into enemy fire. How much of it each part adds is in src/data/parts.json.
 */
export const veilSpec = {
  phantoms: {
    /** The chance that an enemy volley is doubled by a phantom one, for each point of exposure... */
    chancePerPoint: num(0.05, 0, 0.5, 0.01, ''),
    /** ...and the most it can be, whatever the exposure. */
    mostChance: num(0.5, 0, 1, 0.05, ''),
    /** How far a phantom volley is turned from the one it doubles, to either side. */
    turnDeg: num(7, 1, 45, 0.5, '°'),
    /** What fills a phantom's middle, where a real bullet is solid, and how much of its radius that takes. */
    holeColor: color('#060408'),
    hole: num(0.58, 0.2, 0.9, 0.02, ''),
    /** One swell and fade of a phantom, and how faint it gets between two. */
    fadeMs: num(500, 100, 3000, 50, 'ms'),
    faintest: num(0.45, 0, 1, 0.05, ''),
    /** 1 shows phantoms plainly, as the setting does, whatever you wear... */
    plain: num(0, 0, 1, 1, ''),
    /** ...and how strong they are then. */
    plainAlpha: num(0.25, 0, 1, 0.05, ''),
  },
  sight: {
    /** The lines Second sight draws ahead of each enemy bullet, in the scanner's colour. */
    width: num(1, 0.5, 4, 0.5, 'px'),
    alpha: num(0.4, 0.05, 1, 0.05, ''),
  },
  veil: {
    /** An echo's ring, which closes on the place it fires from. */
    echoRadius: num(20, 4, 60, 1, 'px'),
    /** How far the ring of a stillness goes as it begins, and how long it takes. */
    stillRadius: num(620, 50, 1200, 10, 'px'),
    stillMs: num(450, 50, 2000, 10, 'ms'),
    /** How much colour the picture's edge loses while bullets are slowed. Low quality takes none. */
    stillDrain: num(0.7, 0, 1, 0.05, ''),
    /** How long the flare lasts when heat burns a pip of your armour away. */
    burnMs: num(300, 50, 1500, 10, 'ms'),
    /** The edge light of a part the Veil has touched, which is near black and would be lost on a dark floor: how bright it is, and the sector light below which it shows. Where the light is as dim as 0 it is at its full. */
    rimLight: num(0.4, 0, 2, 0.05, ''),
    rimBelow: num(0.5, 0.05, 1.5, 0.05, ''),
  },
};
