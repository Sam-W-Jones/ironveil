import { Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bake } from '../../src/models/bake';
import { Kit } from '../../src/models/kit';
import { B } from '../../src/models/shapes';
import { breaking, nearest, shardsOf, spread } from '../../src/models/shards';
import { finish } from '../../src/models/steps';

/** Breaking a baked shape into pieces, for a machine that comes apart. */

/** A row of blocks, and with `ring` a great hoop round them. */
function shape(blocks: number, ring = false) {
  const kit = new Kit(7);
  for (let i = 0; i < blocks; i++) {
    kit.at([i * 1.2, 0, 0], 0, () => kit.hull(i % 2 ? 'dark' : 'plate', B(1, 1, 1)));
  }
  if (ring) {
    kit.lathe('steel', [
      [5, 0],
      [5.3, 0],
      [5.3, 0.3],
      [5, 0.3],
    ]);
  }
  return bake(kit).geometry;
}

const cornersOf = (shards: ReturnType<typeof shardsOf>): number[] =>
  shards.flatMap(({ geometry }) => [...geometry.getIndex()!.array]);

describe('the pieces of a shape', () => {
  it.each([1, 3, 5])('hold every triangle of it once, in %d of them', (count) => {
    const geometry = shape(6, true);
    const shards = shardsOf(geometry, count);
    expect(shards).toHaveLength(count);
    const corners = cornersOf(shards).sort((a, b) => a - b);
    expect(corners).toEqual(
      [...geometry.getAttribute('position').array.keys()].slice(0, corners.length),
    );
    expect(corners).toHaveLength(geometry.getAttribute('position').count);
  });

  it('are never cut through a block', () => {
    const geometry = shape(6);
    for (const { half } of shardsOf(geometry, 6)) expect(half.x).toBeCloseTo(0.5, 1);
  });

  it('cut a ring, which is one solid all the way round', () => {
    for (const { half } of shardsOf(shape(1, true), 6)) expect(half.x).toBeLessThan(5);
  });

  it('share the numbers of the shape, and are made once', () => {
    const geometry = shape(4);
    const shards = shardsOf(geometry, 2);
    expect(shards[0]!.geometry.getAttribute('position')).toBe(geometry.getAttribute('position'));
    expect(shardsOf(geometry, 2)).toBe(shards);
    expect(shardsOf(geometry, 3)).not.toBe(shards);
  });

  it('go most to the largest shapes, and at least one to each', () => {
    const root = new Group();
    for (const blocks of [1, 12]) root.add(new Mesh(shape(blocks)));
    const [small, large] = finish(breaking(root, 10));
    expect(small!.shards.length).toBeGreaterThanOrEqual(1);
    expect(large!.shards.length).toBeGreaterThan(small!.shards.length * 2);
  });
});

describe('spreading points out', () => {
  const row = [0, 1, 2, 3, 10].map((x) => new Vector3(x, 0, 0));

  it('starts furthest from the middle, and goes on to the furthest from those', () => {
    expect(spread(row, 3).map(({ x }) => x)).toEqual([10, 0, 3]);
    expect(spread(row, 9)).toHaveLength(5);
  });

  it('finds the nearest', () => {
    expect(nearest(row, new Vector3(2.2, 5, 0))).toBe(2);
  });
});
