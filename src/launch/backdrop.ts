import { mix, smooth, span } from './curve';
import type { Scene } from './shots';
import type { SkyView } from './sky';
import type { ShotName } from './timeline';

/** How the sky lies in a shot. */
export function skyOf(name: ShotName, { ms, cues, side, spots }: Scene): SkyView {
  if (name === 'out') {
    const after = smooth(span((ms - cues.muzzle) / cues.beat, 0.95, 1.15));
    // The sun rakes along the ship's flank from out of the picture; behind the camera the planet fills the foot of it.
    return {
      edge: mix(-4, 4, after),
      toward: side * mix(116, 24, after),
      sun: mix(26, 5, after),
      glare: mix(0.55, 0.5, after),
    };
  }
  if (name === 'pose' || name === 'dive') {
    // It stands over the shoulder that is not behind the weapon, and goes behind it as the camera moves round.
    const { armSide: lead } = spots;
    return {
      edge: 0,
      toward: 180 - side * 16 + lead * (side === lead ? 8 : 14),
      sun: 12.5,
      glare: 0.55 + 0.45 * span(ms, cues.open - 160, cues.open + 200),
    };
  }
  // Down the barrel, a sliver of the planet's lit edge.
  return { edge: 12.9, toward: side * 48, sun: 1, glare: 0.1, lit: 1.5 };
}
