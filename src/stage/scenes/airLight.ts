import { Color } from 'three';
import type { Tuning } from '../../config/tuning';
import type { CueDef } from '../../data/sceneSchemas';
import type { World } from '../../sim/world';
import type { Moment } from '../moment';
import { sectorLight } from '../sectorLight';
import { eased } from './track';

const lampColour = new Color();

/**
 * How much of the room's light a scene goes without, from near: a machine of
 * bright plates that moves fast in a strong light flickers over much of the
 * picture. A sector that is as dark as that already keeps all it has.
 */
export const duskOf = (world: World, { scenes }: Tuning): number =>
  Math.max(0, 1 - scenes.dusk / Math.max(1e-6, sectorLight(world).key));

/** How much of the light the cues of a scene have put out at a moment. `fade` is how long that takes, as a share of the scene. */
export function putOut(cues: readonly CueDef[], share: number, fade: number): number {
  let dark = 0;
  for (const cue of cues) {
    if (cue.kind !== 'dark') continue;
    const { at, until, depth } = cue;
    // One that is there from the first moment does not have to come.
    const come = at === 0 ? 1 : (share - at) / fade;
    dark = Math.max(dark, depth * eased('smooth', Math.min(come, (until + fade - share) / fade)));
  }
  return dark;
}

/** What dust looks like in the sector's light: from above, and in its own shade. */
export function airLight({ world, tuning }: Moment, top: Color, under: Color): void {
  const { sceneDust, light } = tuning;
  const { key, keyColor, lamp } = sectorLight(world);
  // It hangs in the light of the whole room, so it takes only some of the key's colour, and is never quite dark.
  top.set('#ffffff').lerp(lampColour.set(keyColor), sceneDust.tint);
  top.multiplyScalar(key * sceneDust.keyLight + sceneDust.least);
  lampColour.set(light.lampColor).multiplyScalar(lamp * sceneDust.lampLight);
  top.add(lampColour).multiply(lampColour.set(sceneDust.color));
  under.copy(top).multiplyScalar(sceneDust.shade);
}
