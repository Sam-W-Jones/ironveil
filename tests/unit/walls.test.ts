import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { PLACE_IDS } from '../../src/data/modelIds';
import { bake } from '../../src/models/bake';
import { Kit } from '../../src/models/kit';
import type { BlockSize } from '../../src/stage/blocks';
import { WALL_FORMS } from '../../src/stage/wallForms';

/** Bullets stop at a wall's rectangle in their own plane, so each form must reach just that far, just that high. */

/** Walls as rooms have them: across and down, whole, cut by a door, and as short as one is ever cut. */
const SIZES: readonly BlockSize[] = [
  { width: 40, height: 0.95, depth: 0.807 },
  { width: 11.3, height: 0.95, depth: 0.807 },
  { width: 0.6, height: 0.95, depth: 32.3 },
  { width: 0.6, height: 0.95, depth: 8.5 },
];

/** The box round what a form draws, and its triangles. */
function drawn(place: (typeof PLACE_IDS)[number], size: BlockSize) {
  const kit = new Kit(1);
  WALL_FORMS[place](kit, size);
  const { geometry } = bake(kit);
  geometry.computeBoundingBox();
  const triangles = geometry.getAttribute('position').count / 3;
  return { box: geometry.boundingBox!, triangles };
}

describe.each(PLACE_IDS)('the walls of %s', (place) => {
  it.each(SIZES)('fill their rectangle and stand no further out: $width by $depth', (size) => {
    const { box } = drawn(place, size);
    // A hundredth of a unit is under half a pixel of the room.
    expect(Math.abs(box.max.x - size.width / 2)).toBeLessThan(0.011);
    expect(Math.abs(box.min.x + size.width / 2)).toBeLessThan(0.011);
    expect(Math.abs(box.max.z - size.depth / 2)).toBeLessThan(0.011);
    expect(Math.abs(box.min.z + size.depth / 2)).toBeLessThan(0.011);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.001);
    // A post may stand a pixel proud of the plane.
    expect(box.max.y).toBeGreaterThan(size.height - 0.001);
    expect(box.max.y).toBeLessThan(size.height + 0.03);
  });

  it('take no more triangles than a few mechs do', () => {
    const all = SIZES.reduce((sum, size) => sum + drawn(place, size).triangles, 0);
    expect(all).toBeLessThan(30_000);
  });

  it('come out the same each time', () => {
    const make = (): ArrayLike<number> => {
      const kit = new Kit(1);
      WALL_FORMS[place](kit, SIZES[0]!);
      return bake(kit).geometry.getAttribute('position').array;
    };
    expect(make()).toEqual(make());
  });
});

it('the lit strip of a wall is far dimmer than a door that is open', () => {
  const { floor, fixtures } = defaultTuning();
  const light = (colour: string, strength: number): number => {
    const { r, g, b } = new Color(colour);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) * strength;
  };
  const strip = light(floor.galleryColor, floor.galleryLight);
  expect(strip).toBeLessThan(light(fixtures.openColor, fixtures.openLight) / 3);
});
