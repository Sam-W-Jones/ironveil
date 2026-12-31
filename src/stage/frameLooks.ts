import { Color } from 'three';
import type { Tuning } from '../config/tuning';
import { lookMaker } from './looks';
import { markColour, type MarkLook } from './marks';

/** The looks of what the core and legs show (Phase 12), all from your bullets' colour, so that none looks like something to keep away from. */
export interface FrameLooks {
  /** A bright line, for rings and arcs. */
  readonly edge: MarkLook;
  /** A soft disc that lights even a dark floor. */
  readonly floor: MarkLook;
  readonly flame: MarkLook;
  /** Light thrown on the floor: for `marks.light`. */
  readonly light: MarkLook;
  /** A flat sheet, faint enough to see everything through. */
  readonly sheet: MarkLook;
  /** A plate or a cut: a hard-edged bar. */
  readonly slab: MarkLook;
  /** A tongue of heat: brightest at its root. */
  readonly tongue: MarkLook;
  /** Smoke: wide, dim and soft, and paler than a light would be. */
  readonly haze: MarkLook;
}

/** What smoke is paled with. */
const ASH = new Color('#8fa3ad');

export const frameLooks = (): ((tuning: Tuning) => FrameLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.6), alpha: 0.9, light: 0.6 },
      floor: { colour: markColour(colour, 0.5), alpha: 1, soft: 0.6, light: 0.8 },
      flame: { colour: markColour(colour, 1.4), alpha: 1, soft: 1, light: 1 },
      light: { colour: markColour(colour, 1.2), alpha: 1, soft: 1 },
      sheet: { colour: markColour(colour, 0.5), alpha: 1, soft: 0.05, light: 1 },
      slab: { colour: markColour(colour, 1.2), alpha: 0.95, band: true, soft: 0.25, light: 0.3 },
      tongue: { colour: markColour(colour, 1.5), alpha: 1, flame: true, light: 1 },
      haze: { colour: markColour(colour, 0.3).lerp(ASH, 0.35), alpha: 0.6, soft: 1 },
    }),
  );
