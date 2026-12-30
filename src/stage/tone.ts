import type { Tuning } from '../config/tuning';
import { markColour, type MarkLook } from './marks';

/** The looks a fight's light is drawn in, made from the tuning's colours. */
export interface HotLooks {
  /** A flame or a burning glow, bright enough to bloom. */
  readonly flame: MarkLook;
  /** The white heart of a flash. */
  readonly core: MarkLook;
  /** Light thrown on the floor: for `marks.light`. */
  readonly pool: MarkLook;
}

/** Makes the looks again only when a colour changes, so drawing makes no garbage. */
export function hotLooks(): (tuning: Tuning) => HotLooks {
  let key = '';
  let looks: HotLooks | null = null;
  return ({ sparks, light }) => {
    const wanted = [sparks.hotColor, sparks.flashColor, light.flashFloor].join();
    if (!looks || key !== wanted) {
      key = wanted;
      looks = {
        flame: { colour: markColour(sparks.hotColor, 2.2), alpha: 1, soft: 1, light: 1 },
        core: { colour: markColour(sparks.flashColor, 3.5), alpha: 1, soft: 1, light: 1 },
        pool: {
          colour: markColour(sparks.hotColor, light.flashFloor),
          alpha: 1,
          soft: 1,
          light: 1,
        },
      };
    }
    return looks;
  };
}
