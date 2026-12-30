import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { bake } from '../models/bake';
import type { Point } from '../models/hull';
import { Kit } from '../models/kit';
import { occlude } from '../models/occlusion';
import { ModelRandom } from '../models/random';
import type { BlockSize } from './blocks';
import { corners, onFront, slab, spaced, type CoverBlock } from './coverParts';

/** How much of its health a crate has lost, in the steps it shows: whole, dented, and about to go. */
export const DAMAGE_STEPS = 3;

/** One piece of a crate: a board, a slat, a strap or a post. It moves as one. */
export interface CratePiece {
  /** Its corners, among the shape's. */
  readonly from: number;
  readonly to: number;
  readonly centre: Vector3;
  /** How far it reaches each way. */
  readonly half: Vector3;
  /** Where each step of damage has it, or null where it is gone. */
  readonly poses: readonly (Matrix4 | null)[];
  /** Whether it is only the dark inside, which nothing is left of once the crate breaks. */
  readonly inside: boolean;
}

/** A crate, about the middle of its foot, in the blocks' kit units. */
export interface CrateShape {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly shade: Float32Array;
  readonly role: Float32Array;
  readonly pieces: readonly CratePiece[];
}

/** How a step of damage moves a piece: turned about `about`, then shifted. */
interface Shift {
  readonly turn?: Point;
  readonly move?: Point;
  readonly about?: Point;
}

interface Draft {
  readonly draw: (kit: Kit) => void;
  readonly inside?: boolean;
  /** Where the second and third steps have it. The third is as the second unless given, and null is gone. */
  readonly dented?: Shift | null;
  readonly sprung?: Shift | null;
}

/** How coarse a grid its shading is worked out on, in kit units, and how strong it is. */
const SHADE_CELL = 0.075;
const SHADE_POWER = 0.8;

/** How wide a board and how far apart the straps are, in kit units as seen. */
const BOARD = 0.36;
const STRAPS = 1.1;

/**
 * A crate: thin boards with gaps between them, on four thin posts, held by
 * two straps. Everything about it is lighter than cover, which is one thick
 * lid. Its boards are as wide and deep as its block, though no two end in
 * quite the same place.
 */
const drafts = (block: CoverBlock): Draft[] => [
  { draw: (kit) => tray(kit, block), inside: true },
  ...boards(block),
  ...straps(block),
  ...slats(block),
  ...posts(block),
];

const between = ({ random }: CoverBlock, from: number, to: number): number =>
  from + (to - from) * random.next();
const either = ({ random }: CoverBlock): 1 | -1 => (random.next() > 0.5 ? 1 : -1);

/** The lid's boards. Two of them are in halves, which part as they break. */
function boards(block: CoverBlock): Draft[] {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const x = l / 2;
  const list: Draft[] = [];
  const rows = spaced(d, BOARD * sz, 2);
  const half = d / rows.length / 2 - 0.018 * sz;
  const first = Math.floor(random.next() * rows.length);
  const second = (first + 1 + Math.floor(random.next() * (rows.length - 1))) % rows.length;
  rows.forEach((at, i) => {
    const top = h - 0.006 - random.next() * 0.022;
    const ends = [-x + random.next() * 0.045 * sx, x - random.next() * 0.045 * sx] as const;
    const tone = between(block, 0.78, 1.12);
    const board = (from: number, to: number) => (kit: Kit) => {
      slab(kit, 'light', [from, to], [top - 0.05, top], [at - half, at + half], tone, 0.012);
      for (const nail of [from + 0.07 * sx, to - 0.07 * sx]) {
        slab(
          kit,
          'dark',
          [nail - 0.018 * sx, nail + 0.018 * sx],
          [top - 0.01, top + 0.004],
          [at - 0.018 * sz, at + 0.018 * sz],
          0.6,
          0.004,
        );
      }
    };
    if (i !== first && i !== second) {
      const loose = Math.abs(i - first) === 1 ? 1 : 0.35;
      const turn = either(block) * 0.05 * loose;
      list.push({
        draw: board(...ends),
        dented: { turn: [0, turn * 0.5, 0] },
        sprung: { turn: [0, turn, either(block) * 0.07 * loose], move: [0, 0.03 * loose, 0] },
      });
      return;
    }
    const split = between(block, -0.22, 0.22) * l;
    const sag = i === first;
    for (const side of [-1, 1] as const) {
      const [from, to] = side < 0 ? [ends[0], split - 0.012 * sx] : [split + 0.012 * sx, ends[1]];
      const hinge: Point = [side < 0 ? ends[0] : ends[1], top, at];
      const fold = Math.min(0.5, 0.17 / Math.abs(split - hinge[0]));
      const down = { turn: [0, either(block) * 0.05, side * fold] as Point, about: hinge };
      list.push({
        draw: board(from, to),
        dented: sag ? down : {},
        // The first has fallen in by then, and the other has sprung up out of the lid.
        sprung: sag ? null : { turn: [0, side * 0.09, -side * fold * 0.75], about: hinge },
      });
    }
  });

  return list;
}

/** The straps round it. One gives way at the end. */
function straps(block: CoverBlock): Draft[] {
  const { length: l, height: h, depth: d, random, sx } = block;
  const z = d / 2;
  const list: Draft[] = [];
  const places = spaced(l * 0.92, STRAPS * sx, 2);
  const gone = Math.floor(random.next() * places.length);
  const wide = 0.05 * sx;
  places.forEach((at, i) => {
    const strap = (from: number, to: number) => (kit: Kit) => {
      slab(kit, 'ink', [at - wide, at + wide], [h - 0.01, h + 0.022], [from, to], 1, 0.008);
      if (to === z)
        slab(kit, 'ink', [at - wide, at + wide], [0.1, h], [z - 0.03, z + 0.005], 1, 0.008);
    };
    if (i !== gone) {
      list.push({ draw: strap(-z, z), sprung: { turn: [0, either(block) * 0.04, 0] } });
      return;
    }
    const cut = between(block, -0.3, 0.1) * d;
    const away = either(block);
    list.push({
      draw: strap(-z, cut),
      sprung: { turn: [0.1, away * 0.34, 0], about: [at, h, -z] },
    });
    list.push({
      draw: strap(cut, z),
      sprung: { turn: [-0.05, away * 0.26, 0], about: [at, h, z] },
    });
  });

  return list;
}

/** The side in view: two slats between the posts. */
function slats(block: CoverBlock): Draft[] {
  const high = block.height * 0.3;
  return [0.13, 0.5].map((share, i): Draft => {
    const low = block.height * share;
    const tilt = either(block) * 0.05;
    return {
      draw: (kit) =>
        onFront(kit, block, (across) =>
          slab(
            kit,
            'light',
            [-across / 2 + 0.02, across / 2 - 0.02],
            [low, low + high],
            [-0.05, -0.01],
            0.9,
            0.012,
          ),
        ),
      dented: i ? (block.end ? { turn: [tilt, 0, 0] } : { turn: [0, 0, tilt] }) : {},
      sprung: block.end
        ? { turn: [tilt * (i ? 2.2 : 1), 0, 0], move: [-0.04, -0.03 * i, 0] }
        : { turn: [0, 0, tilt * (i ? 2.2 : 1)], move: [0, -0.03 * i, -0.04] },
    };
  });
}

/** The thin posts at its corners. */
function posts({ length: l, height: h, depth: d, sx, sz }: CoverBlock): Draft[] {
  const [px, pz] = [Math.min(0.07 * sx, l * 0.12), Math.min(0.07 * sz, d * 0.12)];
  const at = corners(l / 2 - 0.03 - px / 2, d / 2 - 0.03 - pz / 2);
  return at.map(([x, z]) => ({
    draw: (kit) => {
      const across = [x - px / 2, x + px / 2] as const;
      slab(kit, 'base', across, [0, h - 0.06], [z - pz / 2, z + pz / 2], 1, 0.015);
    },
  }));
}

/** What is inside a crate: nothing, and the dark. */
function tray(kit: Kit, { length: l, height: h, depth: d }: CoverBlock): void {
  const [x, z] = [l / 2 - 0.05, d / 2 - 0.06];
  slab(kit, 'dark', [-x, x], [0.02, 0.07], [-z, z], 0.5);
  for (const side of [-1, 1]) {
    const [ox, oz] = [side * (x - 0.02), side * (z - 0.02)];
    slab(kit, 'dark', [ox - 0.02, ox + 0.02], [0.05, h - 0.07], [-z, z], 0.55, 0.008);
    slab(kit, 'dark', [-x, x], [0.05, h - 0.07], [oz - 0.02, oz + 0.02], 0.55, 0.008);
  }
}

const poseOf = (shift: Shift, centre: Vector3): Matrix4 => {
  const { turn = [0, 0, 0], move = [0, 0, 0], about = centre.toArray() } = shift;
  const [x, y, z] = about;
  return new Matrix4()
    .makeRotationFromQuaternion(new Quaternion().setFromEuler(new Euler(...turn)))
    .setPosition(x + move[0], y + move[1], z + move[2])
    .multiply(new Matrix4().makeTranslation(-x, -y, -z));
};

/** Draws a crate of this size. `stretch` is how much deeper it stands than it is seen: see space.ts. */
export function buildCrate(
  { width, height, depth }: BlockSize,
  stretch: number,
  seed: number,
): CrateShape {
  const random = new ModelRandom(seed);
  random.next();
  // Its boards run the longer way. A square one's may run either.
  const ratio = depth / stretch / width;
  const end = Math.abs(ratio - 1) < 0.15 ? random.next() > 0.5 : ratio > 1;
  const block: CoverBlock = end
    ? { length: depth, depth: width, sx: stretch, sz: 1, height, end, random }
    : { length: width, depth, sx: 1, sz: stretch, height, end, random };
  const turned = new Matrix4().makeRotationY(end ? -Math.PI / 2 : 0);
  const made = drafts(block).map((draft, i) => {
    const kit = new Kit(seed + i);
    draft.draw(kit);
    return { draft, geometry: bake(kit).geometry };
  });
  occlude(
    made.map(({ geometry }) => ({ geometry, place: new Matrix4() })),
    SHADE_CELL,
    SHADE_POWER,
  );
  const count = made.reduce((sum, { geometry }) => sum + geometry.getAttribute('shade').count, 0);
  const shape = {
    position: new Float32Array(count * 3),
    normal: new Float32Array(count * 3),
    shade: new Float32Array(count),
    role: new Float32Array(count),
  };
  let from = 0;
  const pieces = made.map(({ draft, geometry }): CratePiece => {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const centre = box.getCenter(new Vector3());
    const back = turned.clone().invert();
    // A pose is worked out as the crate was drawn, so it is turned with it.
    const pose = (shift: Shift): Matrix4 =>
      turned.clone().multiply(poseOf(shift, centre)).multiply(back);
    const { dented = {}, sprung = dented } = draft;
    geometry.applyMatrix4(turned);
    for (const name of ['position', 'normal', 'shade', 'role'] as const) {
      const attribute = geometry.getAttribute(name);
      shape[name].set(attribute.array, from * attribute.itemSize);
    }
    const start = from;
    from += geometry.getAttribute('shade').count;
    geometry.computeBoundingBox();
    return {
      from: start,
      to: from,
      centre: geometry.boundingBox!.getCenter(new Vector3()),
      half: geometry.boundingBox!.getSize(new Vector3()).multiplyScalar(0.5),
      poses: [new Matrix4(), dented && pose(dented), sprung && pose(sprung)],
      inside: draft.inside ?? false,
    };
  });
  return { ...shape, pieces };
}
