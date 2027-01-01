import { num } from './spec';

/** The refit bay's tuning. tuning.ts takes it in, so it shows in the debug panel with the rest. */
export const refitSpec = {
  refit: {
    /** How far the camera moves in on the mech before the bay fades up. */
    zoom: num(2.4, 1, 4, 0.1, '×'),
    /** How long the way to the bay takes, in and out. */
    zoomMs: num(500, 0, 1500, 50, 'ms'),
    /** How long a newly fitted part takes to be printed. */
    printMs: num(700, 0, 3000, 50, 'ms'),
    /** How far dragging turns the mech, for each pixel dragged. */
    dragDeg: num(0.49, 0.1, 2, 0.01, '°'),
  },
  /**
   * Scrap, and what it buys: see src/sim/works.ts. What a door's prize of it
   * comes to is in src/data/sectors.json.
   */
  scrap: {
    /** What stripping a part gives, by its tier. */
    civil: num(1, 0, 20, 1, ''),
    military: num(2, 0, 20, 1, ''),
    prototype: num(3, 0, 20, 1, ''),
    veil: num(5, 0, 20, 1, ''),
    /** What an upgrade costs... */
    upgradeCost: num(10, 0, 40, 1, ''),
    /** ...and the share of that you get back with the part's own scrap when you strip an upgraded one, rounded down. */
    backShare: num(0.5, 0, 1, 0.05, ''),
    /** How long the HUD shows your scrap after it changes, if the words rule asks for less. */
    showMs: num(4000, 0, 15000, 100, 'ms'),
  },
};
