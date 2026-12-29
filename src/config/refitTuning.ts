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
};
