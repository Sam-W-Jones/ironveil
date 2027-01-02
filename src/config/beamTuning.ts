import { num } from './spec';

/**
 * How the beams of yours look, and how a slow arm shows that it is ready again.
 * How wide one is, how long it stands and how long its trace takes to go are its
 * pattern's own (src/data/patterns.json). tuning.ts takes this in.
 */
export const beamSpec = {
  beamLook: {
    /** The white heart of a beam, as a share of its width, and the soft light round it, in times of it. */
    heart: num(0.5, 0, 1, 0.05, ''),
    halo: num(4.4, 1, 10, 0.1, '×'),
    /** How large the flash at the muzzle is, the one where it ends, and the one on each thing it goes through. */
    muzzlePx: num(58, 0, 160, 2, 'px'),
    endPx: num(34, 0, 120, 1, 'px'),
    metPx: num(24, 0, 120, 1, 'px'),
    /** The longest the flash on a thing it goes through burns. */
    metMs: num(200, 20, 600, 10, 'ms'),
    /** How many sparks fly off each thing it meets, and where it ends. */
    sparks: num(22, 0, 60, 1, ''),
    /** How brightly it lights the floor along its way, and how far apart those lights are. */
    pool: num(0.5, 0, 2, 0.05, ''),
    poolEvery: num(70, 20, 300, 5, 'px'),
    /** How wide its trace is as it begins to go, as a share of the beam, and how far apart the motes in it are. */
    trace: num(0.7, 0, 2, 0.05, ''),
    moteEvery: num(38, 10, 200, 2, 'px'),
  },
  readyLook: {
    /** How far back to ready a slow arm is before its coil begins to come up, from 0 to 1. */
    from: num(0.25, 0, 0.9, 0.05, ''),
    /** How bright the coil is the moment before it is ready: at ready it is fully lit. */
    most: num(0.6, 0, 1, 0.05, ''),
    /** The light at the muzzle of a gun that is ready, and the ring that closes on it as it is heard coming, to be there as it is. */
    lightPx: num(7, 0, 30, 0.5, 'px'),
    ringPx: num(26, 0, 60, 1, 'px'),
  },
};
