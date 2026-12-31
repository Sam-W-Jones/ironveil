import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Dust, type Solid } from '../../src/stage/dust';

/** Dust rolls out along the floor, and up what it meets. */

const wall: Solid = { left: 40, right: 60, back: -500, front: 500 };

/** Where the puffs of one ring are after a while: from one that starts at `x`. */
function ring(solid: readonly Solid[], x = 0): { x: number; y: number; z: number }[] {
  const dust = new Dust();
  dust.solid = solid;
  dust.throw(new Vector3(x, 0, 0), {
    ...{ count: 40, from: 4, reach: 120, size: 4, life: 5, lift: 0, thick: 1 },
  });
  for (let i = 0; i < 60; i++) dust.step(1 / 60);
  dust.draw(new Vector3(0, 0, -1));
  const places = dust.mesh.geometry.getAttribute('place');
  return Array.from({ length: dust.size }, (_, i) => ({
    ...{ x: places.getX(i), y: places.getY(i), z: places.getZ(i) },
  }));
}

describe('dust that is thrown along the floor', () => {
  it('goes on past where a block would be, and stays low, with nothing in its way', () => {
    const puffs = ring([]);
    expect(Math.max(...puffs.map(({ x }) => x))).toBeGreaterThan(wall.right);
    expect(Math.max(...puffs.map(({ y }) => y))).toBeLessThan(5);
  });

  it('climbs a block that stands in its way, and goes no further', () => {
    const puffs = ring([wall]);
    expect(Math.max(...puffs.map(({ x }) => x))).toBeLessThan(wall.left + 0.01);
    expect(Math.max(...puffs.map(({ y }) => y))).toBeGreaterThan(15);
    // What goes the other way knows nothing of it.
    expect(Math.min(...puffs.map(({ x }) => x))).toBeLessThan(-60);
  });

  it('is not held by a block it is thrown up in the middle of', () => {
    const puffs = ring([wall], 50);
    expect(Math.max(...puffs.map(({ x }) => x))).toBeGreaterThan(wall.right + 20);
  });
});
