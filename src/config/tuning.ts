/**
 * Every tunable number in the game lives here (handover working rule 7).
 * Phase 1 adds the debug panel that edits these values live.
 */
export const tuning = {
  view: {
    /** Logical resolution in pixels. The canvas scales to fit the window. */
    width: 960,
    height: 540,
    /** Floor colour of the play area, so the scaled 960 × 540 area is visible. */
    background: '#0b0d12',
  },
  debugText: {
    /** Distance from the top-left corner of the view, in logical pixels. */
    margin: 8,
    fontSizePx: 14,
    color: '#8fa3b8',
  },
};
