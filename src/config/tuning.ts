import { color, fixed, num, valuesOf, type SpecGroups, type Values } from './spec';

/**
 * Every tunable number in the game lives here (handover working rule 7),
 * except content numbers (patterns, enemies, the room), which live in
 * src/data. Each entry gives its starting value and the range of its slider
 * in the debug panel: num(value, min, max, step, unit).
 *
 * The simulation never imports this file: the game passes the live values
 * into createWorld, so tests can build worlds from their own copies.
 */
export const tuningSpec = {
  view: {
    /** Logical resolution in pixels. The canvas scales to fit the window. */
    width: fixed(960),
    height: fixed(540),
    /** Shown only where the room does not cover the view. */
    background: color('#0b0d12'),
  },
  loop: {
    /**
     * The most simulation steps one drawn frame may run. When the game falls
     * further behind than this, it slows down rather than jumping ahead.
     */
    maxStepsPerFrame: num(4, 1, 10, 1, 'steps'),
    /**
     * A gap between frames within this many ms of one step (16.67 ms) counts
     * as exactly one step, so timer jitter on a 60 Hz screen never causes a
     * frame with zero or two steps.
     */
    snapMs: num(1, 0, 4, 0.25, 'ms'),
  },
  room: {
    floorColor: color('#0b0d12'),
    /** Faint floor lines, so movement is visible against the floor. */
    gridColor: color('#141a23'),
    /** Distance between floor lines; 0 hides them. */
    gridSpacing: num(64, 0, 256, 8, 'px'),
    gridLineWidth: num(1, 0.5, 4, 0.5, 'px'),
    wallColor: color('#202836'),
    coverColor: color('#171d27'),
    coverEdgeColor: color('#344055'),
    /** Outline around cover blocks. */
    coverEdgeWidth: num(2, 0, 8, 0.5, 'px'),
  },
  debug: {
    /** How many recent frames the panel's frame times average over. */
    frameSamples: fixed(120),
    /** How often the open panel refreshes its status lines. */
    refreshMs: num(250, 100, 1000, 50, 'ms'),
  },
} satisfies SpecGroups;

export type Tuning = Values<typeof tuningSpec>;

/** A fresh copy of the starting values. */
export const defaultTuning = (): Tuning => valuesOf(tuningSpec);

/** The live values. The debug panel changes these while the game runs. */
export const tuning: Tuning = defaultTuning();
