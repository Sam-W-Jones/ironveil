import { num } from './spec';

/** The codex's tuning. tuning.ts takes it in, so it shows in the debug panel with the rest. */
export const codexSpec = {
  codex: {
    /** How fast the model on a page turns by itself. It never does for one who asked the system for less motion. */
    turnDeg: num(22, 0, 180, 1, '°/s'),
    /** How long its picture takes to come up out of the dark, and the game's after it. */
    fadeMs: num(250, 0, 1500, 50, 'ms'),
    /** How bright the shape of something you have not met yet is. The studio's dark is 0.015. */
    shade: num(0.035, 0, 0.5, 0.005, ''),
  },
};
