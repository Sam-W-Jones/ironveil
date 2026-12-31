import { mix, smooth, span, through } from './curve';
import { highAt, sizeFrom } from './fall/path';
import { HIGH, type SkyView } from './sky';
import { isFall, type ShotName } from './timeline';
import type { Scene } from './view';

/** How far below level the middle of the planet is, if its edge is this high ahead, in degrees. */
const under = (edge: number): number => sizeFrom(HIGH) - edge;

/** How the sky lies in a shot. */
export function skyOf(
  name: ShotName,
  { ms, cues, side }: Pick<Scene, 'ms' | 'cues' | 'side'>,
): SkyView {
  if (name === 'out') {
    const after = smooth(span((ms - cues.muzzle) / cues.beat, 0.95, 1.15));
    // The sun rakes along the ship's flank from out of the picture; behind the camera the planet fills the foot of it.
    const edge = mix(-4, 4, after);
    return {
      down: under(edge),
      toward: side * mix(116, 24, after),
      high: HIGH,
      sun: edge + mix(26, 5, after),
      glare: mix(0.55, 0.5, after),
    };
  }
  if (isFall(name)) {
    const { tip, shots } = cues;
    const { over, air } = shots;
    // As it tips over, the middle of the planet comes round under it: what was the horizon is the ground.
    const turned = smooth(span(ms, tip - cues.beat * 0.3, mix(over.from, over.to, 0.72)));
    return {
      down: mix(under(4), 90, turned),
      toward: side * 24,
      high: highAt(ms, cues),
      sun: mix(9, 3, turned),
      glare: 0.5 * (1 - turned),
      night: through(ms, [
        [tip, 0],
        [over.to, 0.03],
        [mix(air.from, air.to, 0.6), 0.16],
      ]),
      cover: through(ms, [
        [over.from, 0.5],
        [air.from, 0.46],
        [mix(air.from, air.to, 0.7), 0.98],
      ]),
    };
  }
  // Down the barrel, a sliver of the planet's lit edge.
  return { down: under(12.9), toward: side * 48, high: HIGH, sun: 13.9, glare: 0.1, lit: 1.5 };
}
