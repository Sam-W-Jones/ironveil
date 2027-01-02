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
    /** How wide the light is that fills the barrel of a gun as it comes ready, and the head of that. */
    barrelPx: num(6, 0, 20, 0.5, 'px'),
    lightPx: num(7, 0, 30, 0.5, 'px'),
    /** The ring that closes on the muzzle as the gun is heard coming ready, to be there as it is. */
    ringPx: num(26, 0, 60, 1, 'px'),
    /** The ring round the point you aim at, a part of it for each slow arm, which closes over its wait: 0 shows none. It fits inside the arcs about a staggered enemy. */
    aimRingPx: num(13, 0, 60, 1, 'px'),
    aimRingWidth: num(3, 0.5, 8, 0.5, 'px'),
    aimRingAlpha: num(0.9, 0, 1, 0.05, ''),
    /** How long it flares once the arm is ready. */
    aimFlareMs: num(260, 0, 1000, 10, 'ms'),
  },
};
