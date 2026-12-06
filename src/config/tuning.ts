/**
 * Every tunable number in the game lives here (handover working rule 7),
 * except content numbers (patterns, enemies, the room), which live in
 * src/data. Phase 1's debug panel edits these values live.
 *
 * The simulation never imports this object: the game passes it into
 * createWorld, so tests can build worlds from their own copies.
 */
export const tuning = {
  view: {
    /** Logical resolution in pixels. The canvas scales to fit the window. */
    width: 960,
    height: 540,
    /** Shown only if the room is smaller than the view. */
    background: '#0b0d12',
  },
  loop: {
    /**
     * The most simulation steps one drawn frame may run. When the game falls
     * further behind than this, it slows down rather than jumping ahead.
     */
    maxStepsPerFrame: 4,
    /**
     * A gap between frames within this many ms of one step (16.67 ms) counts
     * as exactly one step, so timer jitter on a 60 Hz screen never causes a
     * frame with zero or two steps.
     */
    snapMs: 1,
  },
  room: {
    floorColor: '#0b0d12',
    /** Faint floor lines, so movement is visible against the floor. */
    gridColor: '#141a23',
    /** Distance between floor lines in pixels; 0 hides them. */
    gridSpacing: 64,
    /** Width of the floor lines, in pixels. */
    gridLineWidth: 1,
    wallColor: '#202836',
    coverColor: '#171d27',
    coverEdgeColor: '#344055',
    /** Width of the outline around cover blocks, in pixels. */
    coverEdgeWidth: 2,
  },
  debugText: {
    /** Distance from the top-left corner of the view, in logical pixels. */
    margin: 8,
    fontSizePx: 14,
    color: '#8fa3b8',
  },
};

export type Tuning = typeof tuning;
