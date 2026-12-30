import { describe, expect, it } from 'vitest';
import { measureFloor, type Pixels } from '../../dev/floorMeasure';
import { PLACE_IDS } from '../../src/data/modelIds';
import type { Rect } from '../../src/data/schemas';
import { lanesTo } from '../../src/stage/floor';
import { FLOOR_KINDS } from '../../src/stage/floorKinds';

/** What needs no graphics card. How the floors look is held by tests/e2e/floor.spec.ts. */

const SIZE = 480;

/** A grey picture, from how light each pixel is, from 0 to 255. */
function picture(light: (x: number, y: number) => number): Pixels {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    data.fill(light(i % SIZE, Math.floor(i / SIZE)), i * 4, i * 4 + 3);
  }
  return { data, width: SIZE, height: SIZE };
}

describe('the measure of a floor', () => {
  it('finds nothing in a bare one, whatever light falls across it', () => {
    const flat = measureFloor(
      picture(() => 40),
      0,
    );
    expect(flat.busiest).toBeCloseTo(0);
    expect(flat.brightest).toBeCloseTo(0.0212, 3);
    const lit = measureFloor(
      picture((x) => 30 + x / 20),
      0,
    );
    expect(lit.busiest).toBeLessThan(0.3);
  });

  it('tells a loud floor from a faint one, and a corner with nothing in it from the rest', () => {
    const tiles = (step: number) => (x: number, y: number) =>
      40 + ((Math.floor(x / 12) + Math.floor(y / 12)) % 2) * step;
    const [faint, loud] = [measureFloor(picture(tiles(3)), 0), measureFloor(picture(tiles(20)), 0)];
    expect(loud.busiest).toBeGreaterThan(faint.busiest * 4);
    const half = measureFloor(
      picture((x, y) => (x < SIZE / 2 ? tiles(20)(x, y) : 40)),
      0,
    );
    expect(half.busiest).toBeCloseTo(loud.busiest, 0);
    expect(half.plainest).toBeLessThan(loud.plainest / 10);
  });

  it('knows rows laid at even steps from seams laid anywhere', () => {
    const seams = (at: readonly number[]) =>
      measureFloor(
        picture((_, y) => (at.some((seam) => Math.abs(y - seam) < 2) ? 10 : 40)),
        0,
      );
    expect(seams([40, 136, 232, 328, 424]).repeats).toBeGreaterThan(0.9);
    expect(seams([60, 170, 330]).repeats).toBeLessThan(0.6);
  });

  it('leaves out the edge it is told to', () => {
    const framed = picture((x, y) => (Math.min(x, y) < 20 ? 255 : 40));
    expect(measureFloor(framed, 0).brightest).toBeGreaterThan(0.9);
    expect(measureFloor(framed, 40).brightest).toBeLessThan(0.03);
  });
});

describe('the lanes painted on a floor', () => {
  const room = { width: 1200, height: 800 };
  const left: Rect = { x: 0, y: 352, w: 24, h: 96 };
  const right: Rect = { x: 1176, y: 352, w: 24, h: 96 };
  const top: Rect = { x: 552, y: 0, w: 96, h: 24 };
  const bottom: Rect = { x: 552, y: 776, w: 96, h: 24 };

  it('lead to the doors there are, and to no others', () => {
    expect(lanesTo(room, [left])).toEqual([1, 0, 0, 0]);
    expect(lanesTo(room, [right, top])).toEqual([0, 1, 1, 0]);
    expect(lanesTo(room, [bottom])).toEqual([0, 0, 0, 1]);
    expect(lanesTo(room, [left, right, top, bottom])).toEqual([1, 1, 1, 1]);
  });

  it('run straight across a room with no doors', () => {
    expect(lanesTo(room, [])).toEqual([1, 1, 0, 0]);
  });
});

it('every kind of place has a floor of its own', () => {
  const shaders = PLACE_IDS.map((place) => FLOOR_KINDS[place]);
  expect(new Set(shaders).size).toBe(PLACE_IDS.length);
  for (const shader of shaders) {
    expect(shader.match(/Ground ground\(vec2 p\)/g)).toHaveLength(1);
    expect(shader).not.toContain('undefined');
  }
});
