import { Box3, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { PLACE_IDS } from '../../src/data/modelIds';
import type { Rect } from '../../src/data/schemas';
import { ROLES } from '../../src/models/roles';
import { MIN_BLOCK_SIZE } from '../../src/sim/limits';
import { BLOCK_SCALE } from '../../src/stage/blocks';
import { COVER_SETS, kindOf } from '../../src/stage/coverForms';
import { coverGeometry, looksOf } from '../../src/stage/coverModel';
import { spaceOf } from '../../src/stage/fightStage';
import { depthOf, roomYOf } from '../../src/stage/space';

/** Cover in each kind of place (plan, Phase 9): what is drawn must be what stops a shot. */

const space = spaceOf(tuning.stage);
const rooms = [...loadBuiltInContent().rooms.values()];
const stretch = depthOf(space, 1);

/** Every size of block that a room holds, and some at the ends of what its data may ask for. */
const sizes = new Map<string, readonly [w: number, h: number]>();
const add = (w: number, h: number): unknown => sizes.set(`${w} by ${h}`, [w, h]);
for (const { cover } of rooms) for (const { w, h } of cover) add(w, h);
const least = MIN_BLOCK_SIZE;
for (const [w, h] of [
  [least, least],
  [least, 60],
  [60, least],
  [least, 400],
  [400, least],
  [320, 220],
]) {
  add(w, h);
}

/** Eight of one size, far apart, so that every form and look of it is likely to be among them. */
const eightOf = (w: number, h: number): Rect[] =>
  Array.from({ length: 8 }, (_, i) => ({ x: 100 + i * 611, y: 100 + i * 37, w, h }));

/** What of a room's cover is over one block's middle, in room pixels about that middle. */
function seenOver(geometry: BufferGeometry, block: Rect): Box3 {
  const position = geometry.getAttribute('position');
  const box = new Box3();
  const point = new Vector3();
  const middle = block.x + block.w / 2;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).multiplyScalar(BLOCK_SCALE);
    if (Math.abs(point.x - middle) > 305) continue;
    box.expandByPoint(
      point.set(point.x - middle, point.y, roomYOf(space, point.z) - block.y - block.h / 2),
    );
  }
  return box;
}

describe.each(PLACE_IDS)('cover in %s', (place) => {
  it.each([...sizes])('fills a block of %s exactly, up to where shots stop', (_, [w, h]) => {
    const blocks = eightOf(w, h);
    const geometry = coverGeometry(blocks, place, space);
    if (!geometry) throw new Error('nothing drawn');
    for (const block of blocks) {
      const { min, max } = seenOver(geometry, block);
      // A pixel either way: chipped rock and round tanks do not end in a straight line.
      for (const [edge, drawn] of [
        [w / 2, max.x],
        [-w / 2, min.x],
        [h / 2, max.z],
        [-h / 2, min.z],
      ]) {
        expect(Math.abs(drawn - edge), `an edge at ${edge}`).toBeLessThan(1);
      }
      expect(min.y).toBeGreaterThan(-0.5);
      expect(Math.abs(max.y - space.plane), 'its top').toBeLessThan(4);
    }
    geometry.dispose();
  });

  it('has at least two forms for every kind of block, and all draw something of their own', () => {
    for (const forms of Object.values(COVER_SETS[place])) {
      expect(forms.length).toBeGreaterThanOrEqual(2);
      expect(new Set(forms).size).toBe(forms.length);
    }
  });

  it('never repeats itself block after block in any room, and looks the same at every visit', () => {
    for (const { id, cover } of rooms) {
      const looks = looksOf(cover, place, space);
      expect(looksOf(cover, place, space)).toEqual(looks);
      const drawn = new Map<string, number[]>();
      cover.forEach((block, i) => {
        const kind = kindOf(
          { width: block.w / BLOCK_SCALE, height: 1, depth: depthOf(space, block.h) / BLOCK_SCALE },
          stretch,
        );
        drawn.set(kind, [...(drawn.get(kind) ?? []), looks[i].form]);
      });
      for (const [kind, forms] of drawn) {
        forms.forEach(
          (form, i) => i && expect(form, `${kind} blocks in ${id}`).not.toBe(forms[i - 1]),
        );
      }
    }
  });

  it.each([10, 80])('is drawn whole with the plane tuned to %i px', (plane) => {
    const blocks = [...sizes.values()].flatMap(([w, h], i) =>
      [0, 1, 2].map((k) => ({ x: 100 + i * 450, y: 100 + k * 450, w, h })),
    );
    const geometry = coverGeometry(blocks, place, { ...space, plane });
    const drawn = geometry?.getAttribute('position').array ?? [];
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.every(Number.isFinite)).toBe(true);
    geometry?.dispose();
  });

  it('never wears what lights up on a mech', () => {
    const geometry = coverGeometry(rooms.flatMap(({ cover }) => cover).slice(0, 40), place, space);
    const roles = new Set(geometry?.getAttribute('role').array);
    for (const role of roles) expect(['glow', 'eye']).not.toContain(ROLES[role]);
    expect(roles.size).toBeGreaterThan(3);
    geometry?.dispose();
  });

  it('keeps every triangle facing the way it was made to, in a mirrored block too', () => {
    const blocks = eightOf(72, 72);
    expect(new Set(looksOf(blocks, place, space).map(({ mirrored }) => mirrored)).size).toBe(2);
    const geometry = coverGeometry(blocks, place, space);
    const [position, normal] = [
      geometry!.getAttribute('position'),
      geometry!.getAttribute('normal'),
    ];
    const [a, b, c, own] = Array.from({ length: 4 }, () => new Vector3());
    let wrong = 0;
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1).sub(a);
      c.fromBufferAttribute(position, i + 2).sub(a);
      if (b.cross(c).dot(own.fromBufferAttribute(normal, i)) < -1e-9) wrong += 1;
    }
    expect(wrong).toBe(0);
    geometry!.dispose();
  });
});

it('draws nothing where a room has no cover', () => {
  expect(coverGeometry([], 'yards', space)).toBeNull();
});
