import { color, num } from './spec';

/**
 * The run's part of the HUD: the map, the boss's bar and card, the prompt and
 * the sector's name, and the short words by things (see hudLayout.ts).
 */
export const runHudSpec = {
  runHud: {
    /** The map's rooms: their size and the gap between them. */
    roomWidth: num(22, 6, 60, 1, 'px'),
    roomHeight: num(13, 4, 45, 1, 'px'),
    roomGap: num(7, 1, 24, 1, 'px'),
    /** The room you are in, those you have been in, and those you only know of. */
    hereColor: color('#b9b9b4'),
    beenColor: color('#5c5c5e'),
    unknownColor: color('#4a4a4e'),
    /** The marks on the map: a boss or an elite room, and a salvage bay. */
    dangerColor: color('#ff6200'),
    bayColor: color('#9db8e8'),
    /** The boss's health. It gives way to the map, and is never wider than the room left of it. */
    bossWidth: num(380, 100, 800, 10, 'px'),
    bossHeight: num(5, 1, 20, 0.5, 'px'),
    bossColor: color('#ff6200'),
    /** The arrows at the edge of the view toward enemies outside it: a boss's is twice the size. */
    edgeColor: color('#ff6200'),
    edgeSize: num(10, 0, 30, 0.5, 'px'),
    edgeInset: num(20, 4, 120, 1, 'px'),
    /** They are weaker the farther off an enemy is, and at their faintest from this far outside the view. */
    edgeFade: num(500, 50, 2000, 10, 'px'),
    /** The prompt for E near the foot of the screen, the lines over it, and a boss's name above its bar. */
    promptSize: num(13.5, 6, 30, 0.5, 'px'),
    /** The gap between those lines. */
    lineGap: num(6, 0, 20, 1, 'px'),
    /** A dark edge round the words that stand over the room, so that they read over a pale floor. */
    outline: num(3, 0, 8, 1, 'px'),
    outlineColor: color('#05070a'),
    /** The sector's name as you enter it, and how long it stays. A boss's card, while it warms up, is the same. */
    bannerSize: num(30, 10, 80, 1, 'px'),
    bannerMs: num(2600, 0, 8000, 100, 'ms'),
    /** How long the banner and the card take to appear and to go. */
    fadeInMs: num(300, 0, 2000, 50, 'ms'),
    fadeOutMs: num(700, 0, 2000, 50, 'ms'),
    /** An elite's trait, by the enemy as it arrives: how long it stays. */
    traitMs: num(1500, 0, 6000, 100, 'ms'),
    /** A part going offline, by its mark: how long each stays. Several stack up from the mark. */
    offlineMs: num(2500, 0, 8000, 100, 'ms'),
    /** Space between an enemy and the trait named over it. */
    tagGap: num(6, 0, 40, 1, 'px'),
    /** A part on the floor shows its name and tier once the mech is this near: how near, and how far below the part they stand, clear of its ring. */
    partReach: num(120, 0, 400, 5, 'px'),
    partDrop: num(47, 0, 80, 1, 'px'),
    /** How long after a run ends its summary appears, so that you see how it ended. */
    summaryMs: num(1300, 0, 5000, 100, 'ms'),
  },
};
