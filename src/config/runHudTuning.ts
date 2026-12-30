import { color, num } from './spec';

/** The run's part of the HUD: the map, the boss's bar, the prompt and the sector's name. */
export const runHudSpec = {
  runHud: {
    /** The map's rooms: their size and the gap between them. */
    roomWidth: num(15, 6, 40, 1, 'px'),
    roomHeight: num(9, 4, 30, 1, 'px'),
    roomGap: num(5, 1, 16, 1, 'px'),
    /** How dark the patch under the map is, so that it reads over a pale wall. */
    mapShade: num(0.55, 0, 1, 0.05, ''),
    /** The room you are in, those you have been in, and those you only know of. */
    hereColor: color('#b9b9b4'),
    beenColor: color('#5c5c5e'),
    unknownColor: color('#4a4a4e'),
    /** The marks on the map: a boss or an elite room, and a salvage bay. */
    dangerColor: color('#ff6200'),
    bayColor: color('#9db8e8'),
    /** The boss's health. */
    bossWidth: num(380, 100, 800, 10, 'px'),
    bossHeight: num(3, 1, 12, 0.5, 'px'),
    bossColor: color('#ff6200'),
    /** The arrows at the edge of the view toward enemies outside it: a boss's is twice the size. */
    edgeColor: color('#ff6200'),
    edgeSize: num(7, 0, 20, 0.5, 'px'),
    edgeInset: num(16, 4, 80, 1, 'px'),
    /** They are weaker the farther off an enemy is, and at their faintest from this far outside the view. */
    edgeFade: num(500, 50, 2000, 10, 'px'),
    /** The prompt for E near the foot of the screen, and the hint over it. */
    promptSize: num(9, 6, 20, 0.5, 'px'),
    /** The sector's name as you enter it, and how long it stays. */
    bannerSize: num(22, 10, 60, 1, 'px'),
    bannerMs: num(2600, 0, 8000, 100, 'ms'),
    /** How long after a run ends its summary appears, so that you see how it ended. */
    summaryMs: num(1300, 0, 5000, 100, 'ms'),
  },
};
