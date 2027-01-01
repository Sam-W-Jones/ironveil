import { num } from './spec';

/** How a controller is read, the title's mech, and when the hints show (plan, Phase 6). */
export const inputSpec = {
  pad: {
    /** How far a stick must be pushed before it counts, and how far is all the way. */
    deadZone: num(0.2, 0, 0.6, 0.02, ''),
    fullAt: num(0.92, 0.5, 1, 0.02, ''),
    /** How far a trigger must be pulled to fire. */
    triggerAt: num(0.3, 0.05, 0.95, 0.05, ''),
    /** How far from the mech the aim lies, with the right stick just past its dead zone and all the way over. */
    aimNear: num(90, 20, 400, 10, 'px'),
    aimFar: num(260, 60, 600, 10, 'px'),
    /** The aim is drawn to an enemy within this angle of it and this distance... */
    pullDeg: num(16, 0, 60, 1, '°'),
    pullRange: num(620, 50, 1500, 10, 'px'),
    /** ...by this share of the way. The settings scale it, down to none. */
    pull: num(0.6, 0, 1, 0.05, ''),
    /** In menus and the refit bay, a stick held over moves again after this long, and then this often. */
    repeatFirstMs: num(380, 100, 1000, 10, 'ms'),
    repeatNextMs: num(110, 30, 500, 10, 'ms'),
    /** How large the mark that shows the aim is. */
    reticleSize: num(7, 0, 24, 0.5, 'px'),
  },
  menu: {
    /** How fast the mech behind the title turns, each second. */
    turnDeg: num(7, 0, 60, 1, '°'),
  },
  /** The lines that teach someone new. */
  hints: {
    /** A bullet this near is one to dash through. */
    nearBullet: num(130, 20, 400, 10, 'px'),
    /** The lift's line shows this near it, and the refit line does not. */
    liftNear: num(150, 20, 400, 10, 'px'),
    /** How long a line stays once it no longer matters. */
    lingerMs: num(1800, 0, 10000, 100, 'ms'),
    /** A line that only tells you something, and asks nothing of you, stays up this long in all and is not said again. */
    tellMs: num(5500, 0, 20000, 100, 'ms'),
    /** How long a run has been on before the first of them, so that it does not come before the name of the place. */
    waitMs: num(900, 0, 5000, 100, 'ms'),
  },
};
