import { BufferAttribute, BufferGeometry, Matrix4 } from 'three';
import type { PlaceId } from '../data/modelIds';
import type { Rect } from '../data/schemas';
import { bake } from '../models/bake';
import { Kit } from '../models/kit';
import { occlude } from '../models/occlusion';
import { BLOCK_SCALE, type BlockSize } from './blocks';
import { addCover, COVER_SETS, kindOf, type CoverLook } from './coverForms';
import { depthOf, type Space } from './space';

/** How coarse a grid a block's shading is worked out on, in its kit's units, and how strong it is. */
const SHADE_CELL = 0.085;
const SHADE_POWER = 0.75;

/** How many ways one form is drawn at one size: its paints and small differences. More would be more to build. */
const LOOKS = 3;

/** The numbers a geometry holds for each vertex. */
const ITEMS = { position: 3, normal: 3, shade: 1, role: 1 } as const;
type Item = keyof typeof ITEMS;
const NAMES = Object.keys(ITEMS) as Item[];

/** One block's shape, about the middle of its foot. */
type Shape = Readonly<Record<Item, Float32Array>>;

/**
 * Every shape made for the place you are in. A room has few sizes of block,
 * and the next room has many of the same, so each is worked out once. All
 * are let go when you come to another place.
 */
const shapes = new Map<string, Shape>();
let shapesOf = '';

function shapeOf(place: PlaceId, size: BlockSize, stretch: number, look: CoverLook): Shape {
  const kept = `${place} ${size.height} ${stretch}`;
  if (kept !== shapesOf) shapes.clear();
  shapesOf = kept;
  const key = [size.width, size.depth, look.form, look.seed].join();
  let shape = shapes.get(key);
  if (!shape) {
    const kit = new Kit(look.seed);
    addCover(kit, place, size, stretch, look);
    const { geometry } = bake(kit);
    occlude([{ geometry, place: new Matrix4() }], SHADE_CELL, SHADE_POWER);
    const listOf = (name: Item): Float32Array => geometry.getAttribute(name).array as Float32Array;
    shape = {
      position: listOf('position'),
      normal: listOf('normal'),
      shade: listOf('shade'),
      role: listOf('role'),
    };
    shapes.set(key, shape);
  }
  return shape;
}

/** How one block of a room looks. */
export interface PlacedLook extends CoverLook {
  /** Whether it is drawn the other way round, left to right. */
  readonly mirrored: boolean;
}

/** A whole number from a block's place, the same each time. */
export function numberOf({ x, y, w, h }: Rect): number {
  let n = 7;
  for (const part of [x, y, w, h]) n = Math.imul(n ^ Math.round(part), 0x45d9f3b) ^ (n >>> 13);
  return n >>> 0;
}

/**
 * How each block of a room looks, by its place in it. Blocks of one kind
 * take its forms in turn, so that two next to each other are seldom alike.
 */
export function looksOf(cover: readonly Rect[], place: PlaceId, space: Space): PlacedLook[] {
  const stretch = depthOf(space, 1);
  const turns = new Map<string, number>();
  return cover.map((rect) => {
    const kind = kindOf(sizeOf(rect, space), stretch);
    const own = numberOf(rect);
    const turn = turns.get(kind) ?? own % COVER_SETS[place][kind].length;
    turns.set(kind, turn + 1);
    return {
      form: turn % COVER_SETS[place][kind].length,
      seed: 1 + ((own >>> 4) % LOOKS),
      mirrored: ((own >>> 9) & 1) === 1,
    };
  });
}

/** A block's size in its kit's units: as high as the bullets' plane, where shots stop. */
const sizeOf = (rect: Rect, space: Space): BlockSize => ({
  width: rect.w / BLOCK_SCALE,
  height: space.plane / BLOCK_SCALE,
  depth: depthOf(space, rect.h) / BLOCK_SCALE,
});

/** All of a room's cover as one shape, in kit units about the room's corner, with each block's corners a group of it, or null where there is none. */
export function coverGeometry(
  cover: readonly Rect[],
  place: PlaceId,
  space: Space,
): BufferGeometry | null {
  if (cover.length === 0) return null;
  const looks = looksOf(cover, place, space);
  const stretch = depthOf(space, 1);
  const parts = cover.map((rect, i) => shapeOf(place, sizeOf(rect, space), stretch, looks[i]));
  const count = parts.reduce((sum, { shade }) => sum + shade.length, 0);
  const geometry = new BufferGeometry();
  const lists = Object.fromEntries(
    NAMES.map((name) => [name, new Float32Array(count * ITEMS[name])]),
  ) as Record<Item, Float32Array>;
  let from = 0;
  parts.forEach((part, i) => {
    for (const name of NAMES) lists[name].set(part[name], from * ITEMS[name]);
    const { x, y, w, h } = cover[i];
    const to = from + part.shade.length;
    move(lists, from, to, (x + w / 2) / BLOCK_SCALE, depthOf(space, y + h / 2) / BLOCK_SCALE);
    if (looks[i].mirrored) mirror(lists, from, to, (x + w / 2) / BLOCK_SCALE);
    geometry.addGroup(from, part.shade.length, 0);
    from = to;
  });
  for (const name of NAMES) {
    geometry.setAttribute(name, new BufferAttribute(lists[name], ITEMS[name]));
  }
  // Its pattern lies where it stands. A crate's goes with its pieces.
  geometry.setAttribute('grain', geometry.getAttribute('position'));
  return geometry;
}

type Lists = Readonly<Record<Item, Float32Array>>;

function move({ position }: Lists, from: number, to: number, x: number, z: number): void {
  for (let i = from * 3; i < to * 3; i += 3) {
    position[i] += x;
    position[i + 2] += z;
  }
}

/** Turns corners `from` to `to` about the line x = `at`. A mirrored triangle runs the other way round, so two of its corners trade places. */
function mirror(lists: Lists, from: number, to: number, at: number): void {
  const { position, normal } = lists;
  for (let i = from * 3; i < to * 3; i += 3) {
    position[i] = 2 * at - position[i];
    normal[i] = -normal[i];
  }
  for (let corner = from; corner < to; corner += 3) {
    for (const name of NAMES) {
      const list = lists[name];
      const size = ITEMS[name];
      for (let k = 0; k < size; k++) {
        const [b, c] = [(corner + 1) * size + k, (corner + 2) * size + k];
        const kept = list[b];
        list[b] = list[c];
        list[c] = kept;
      }
    }
  }
}
