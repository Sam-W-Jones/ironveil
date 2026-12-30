import { num } from './spec';

/** What legs that stand on the floor do to it: the feet of four and six legs, and tracks. All of it is for show. */
export const treadSpec = {
  tread: {
    /** How quickly a hull on tracks comes round to a new direction, once its tracks have, and one on six legs, which walk any way they like meanwhile. */
    hullTurnMs: num(190, 0, 1000, 10, 'ms'),
    sixTurnMs: num(340, 0, 1500, 10, 'ms'),
    /** The dust one foot of six throws up as it comes down: how many puffs, and how far they run. Four legs throw `quadShare` of them. */
    stepPuffs: num(7, 0, 20, 1, ''),
    stepReachPx: num(24, 0, 100, 1, 'px'),
    quadShare: num(0.45, 0, 1, 0.05, ''),
    /** How much dust one track throws up as it runs at full speed, and as it is dragged sideways. 1 is a foot's thruster at full push. */
    trackDust: num(0.4, 0, 3, 0.05, '×'),
    skidDust: num(1.1, 0, 5, 0.1, '×'),
    /** The marks a track leaves: how dark, how long one is, how many stay, and how long each one does. */
    markDark: num(0.3, 0, 0.9, 0.05, ''),
    markPx: num(32, 10, 80, 1, 'px'),
    markMs: num(7000, 500, 30000, 100, 'ms'),
  },
};
