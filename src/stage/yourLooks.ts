import type { Tuning } from '../config/tuning';
import { lookMaker } from './looks';
import { markColour, type MarkLook } from './marks';

/** What everything your heads and back parts draw is made of: your bullets' colour, and white at its hottest. */
export interface YourLooks {
  /** For rings, with ringOf. */
  readonly edge: MarkLook;
  /** A thin fill inside a ring. */
  readonly fill: MarkLook;
  /** A straight line of light, and the bright middle of one. */
  readonly line: MarkLook;
  readonly heart: MarkLook;
  /** The soft light round such a line, with no edge on any side. */
  readonly halo: MarkLook;
  /** A soft glow in the air, and the white middle of a flash. */
  readonly glow: MarkLook;
  readonly core: MarkLook;
  /** Light thrown on the floor: for `marks.light`. */
  readonly pool: MarkLook;
  /** Frost: paler than anything that hurts. */
  readonly frost: MarkLook;
}

export const yourLooks = (): ((tuning: Tuning) => YourLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => {
      const pale = markColour(colour).lerp(markColour('#ffffff'), 0.6);
      return {
        edge: { colour: markColour(colour, 1.7), alpha: 0.95, light: 0.6 },
        fill: { colour: markColour(colour, 0.6), alpha: 1, soft: 0.15, light: 0.9 },
        line: { colour: markColour(colour, 1.7), alpha: 1, soft: 0.9, light: 0.9, band: true },
        heart: {
          colour: pale.clone().multiplyScalar(2.6),
          alpha: 1,
          soft: 0.6,
          light: 0.7,
          band: true,
        },
        halo: {
          ...{ colour: markColour(colour, 1.2), alpha: 1, soft: 1 },
          ...{ light: 1, band: true, ends: 0.16 },
        },
        glow: { colour: markColour(colour, 1.5), alpha: 1, soft: 1, light: 1 },
        core: { colour: pale.clone().multiplyScalar(3), alpha: 1, soft: 1, light: 1 },
        pool: { colour: markColour(colour, 1.3), alpha: 1, soft: 1 },
        frost: { colour: pale.clone().multiplyScalar(0.9), alpha: 1, soft: 0.35, light: 0.7 },
      };
    },
  );
