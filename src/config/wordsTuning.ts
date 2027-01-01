import { color, num } from './spec';

/**
 * The words that come and go over the picture: the launch's lines, a cutscene's
 * caption, the sector's name, hints and notes. One rule for how long and how
 * large (src/ui/wordsRule.ts), so that they read at a glance. The Text setting
 * sets `scale`. The HUD's rows and the menus keep their own sizes.
 */
export const wordsSpec = {
  words: {
    /** How much larger the words are made: 1 for Normal, `largeScale` for Large. The Text setting writes it. */
    scale: num(1, 1, 2, 0.01, '×'),
    largeScale: num(1.33, 1, 2, 0.01, '×'),
    /** How long a text stays up: a base and a time for each letter, and never less than the floor. */
    baseMs: num(1200, 0, 5000, 50, 'ms'),
    letterMs: num(80, 0, 200, 1, 'ms'),
    floorMs: num(2400, 0, 8000, 100, 'ms'),
    /** The smallest a word is drawn, in pixels on a screen 540 tall, and in the launch's own lines. It grows with the screen. */
    minPx: num(16, 8, 40, 1, 'px'),
    launchMinPx: num(20, 8, 60, 1, 'px'),
    /** How long each fades in and out. */
    fadeInMs: num(320, 0, 2000, 20, 'ms'),
    fadeOutMs: num(480, 0, 2000, 20, 'ms'),
    /** The plate under a text, so that it reads over any picture: its colour and how solid it is. */
    plateColor: color('#050507'),
    plate: num(0.86, 0.5, 1, 0.01, ''),
    /** The thinner one under a name by a thing in the room, which the fight still shows through. */
    roomPlate: num(0.6, 0, 1, 0.01, ''),
    /** A speaker's name, a sector, a note: the menus' orange, lightened until it reads 7 to 1 on the plate. Plainly unlike the bullets' colours. */
    nameColor: color('#ffa070'),
    /** Where the launch's lines stand across the screen: 0 is the left margin, 0.5 the middle. */
    launchAcross: num(0.5, 0, 0.5, 0.01, ''),
    /** How many notes of parts gone offline may be up together: the oldest gives way to a new one. */
    stackMost: num(3, 1, 8, 1, ''),
    /** In a fight, words keep to this share of the view's height at the top and at the foot, so that the middle stays clear. */
    topBand: num(0.3, 0, 0.5, 0.01, ''),
    footBand: num(0.78, 0.5, 1, 0.01, ''),
  },
};
