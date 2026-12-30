import type { Kit } from '../models/kit';
import type { Role } from '../models/roles';
import {
  corners,
  corrugated,
  disc,
  onFront,
  PAINTS,
  pick,
  rim,
  ring,
  slab,
  spaced,
  strapAcross,
  strapAlong,
  type CoverBlock,
  type Spot,
} from './coverParts';

/** The Upper Yards' cover: freight, waiting where it was last set down. */

/** A freight container, `paint` over its sheet: folds across its roof, heavy corners, and doors on its end. */
function containerOf(kit: Kit, block: CoverBlock, paint: Role): void {
  const { length: l, height: h, depth: d, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  // What is behind the sheet, and what it stands on.
  slab(kit, 'dark', [-x + 0.06, x - 0.06], [0, h - 0.12], [-z + 0.06, z - 0.06], 0.6);
  corrugated(kit, paint, [-x + 0.08, x - 0.08], h - 0.025, [-z + 0.08, z - 0.08], 0.21 * sx);
  rim(kit, paint, block, 0.075, 0.14);
  // The castings at its corners are what a crane picks it up by.
  const [cx, cz] = [Math.min(0.17 * sx, l * 0.2), Math.min(0.17 * sz, d * 0.25)];
  for (const [px, pz] of corners(x - cx / 2, z - cz / 2)) {
    slab(kit, 'base', [px - cx / 2, px + cx / 2], [0, h], [pz - cz / 2, pz + cz / 2], 1.1, 0.03);
    slab(
      kit,
      'dark',
      [px - cx * 0.2, px + cx * 0.2],
      [h - 0.01, h + 0.004],
      [pz - cz * 0.28, pz + cz * 0.28],
      0.4,
      0.004,
    );
  }
  onFront(kit, block, (wide) => {
    if (block.end) doors(kit, paint, wide, h);
    else {
      slab(kit, paint, [-wide / 2 + 0.1, wide / 2 - 0.1], [0.05, 0.17], [-0.06, 0.0]);
      kit.at([0, 0, -0.03], [Math.PI / 2, 0, 0], () =>
        corrugated(kit, paint, [-wide / 2 + 0.16, wide / 2 - 0.16], 0, [-h + 0.12, -0.17], 0.21),
      );
    }
  });
}

/** A container's doors: two leaves, and the rods that lock them. */
function doors(kit: Kit, paint: Role, wide: number, h: number): void {
  const half = wide / 2 - 0.14;
  for (const side of [-1, 1]) {
    const leaf = side < 0 ? ([-half, -0.012] as const) : ([0.012, half] as const);
    slab(kit, paint, leaf, [0.08, h - 0.14], [-0.05, -0.01]);
    for (const share of [0.3, 0.74]) {
      const x = side * half * share;
      kit.cyl('steel', [x, 0.1, -0.01], [x, h - 0.16, -0.01], 0.024, 0.024, 6);
      slab(kit, 'steel', [x - 0.05, x + 0.05], [0.42, 0.47], [-0.02, 0.02], 0.8, 0.008);
    }
  }
}

const container = (kit: Kit, block: CoverBlock): void =>
  containerOf(kit, block, pick(block.random, PAINTS));

/** Heavy steel cases on a pallet, packed tight and strapped down. */
function cases(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  pallet(kit, block);
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [0.12, h - 0.1], [-z + 0.05, z - 0.05], 0.6);
  const columns = Math.max(1, Math.round(l / sx / 0.95));
  const rows = Math.max(1, Math.round(d / sz / 0.95));
  const [w, deep] = [l / columns, d / rows];
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const [x0, z0] = [-x + i * w, -z + j * deep];
      const top = h - (columns * rows > 1 ? random.next() * 0.045 : 0);
      caseOf(kit, block, [x0 + (i ? 0.02 : 0), x0 + w - (i < columns - 1 ? 0.02 : 0)], top, [
        z0 + (j ? 0.025 : 0),
        z0 + deep - (j < rows - 1 ? 0.025 : 0),
      ]);
    }
  }
  for (const at of spaced(l * 0.94, 1.1 * sx)) strapAcross(kit, block, at, 0.085 * sx);
  if (columns > 1) strapAlong(kit, block, 0, 0.085 * sz);
}

/** One case: a body, a lid that stands over it, and a recess pressed into the lid. */
function caseOf(
  kit: Kit,
  { random, sx, sz }: CoverBlock,
  [x0, x1]: readonly [number, number],
  h: number,
  [z0, z1]: readonly [number, number],
): void {
  const paint: Role = random.next() > 0.45 ? 'base' : pick(random, PAINTS);
  slab(kit, paint, [x0 + 0.03, x1 - 0.03], [0.14, h - 0.2], [z0 + 0.03, z1 - 0.03]);
  slab(kit, paint, [x0, x1], [h - 0.18, h - 0.02], [z0, z1], 1, 0.045);
  const [gx, gz] = [0.13 * sx, 0.13 * sz];
  if (x1 - x0 > gx * 3 && z1 - z0 > gz * 3) {
    slab(kit, paint, [x0 + gx, x1 - gx], [h - 0.03, h], [z0 + gz, z1 - gz], 1.12, 0.02);
  }
  // Its catches, on the side in view.
  for (const share of [0.28, 0.72]) {
    const at = x0 + (x1 - x0) * share;
    slab(
      kit,
      'steel',
      [at - 0.05, at + 0.05],
      [h - 0.28, h - 0.14],
      [z1 - 0.03, z1 - 0.002],
      0.9,
      0.01,
    );
  }
}

/** The skids and boards that freight stands on, seen as dark slots under it. */
function pallet(kit: Kit, { length: l, depth: d }: CoverBlock): void {
  const [x, z] = [l / 2 - 0.04, d / 2 - 0.04];
  slab(kit, 'base', [-x, x], [0.08, 0.14], [-z, z], 0.8);
  for (const at of spaced(l - 0.1, 0.55, 2)) {
    slab(kit, 'base', [at - 0.08, at + 0.08], [0, 0.09], [-z, z], 0.6);
  }
}

/** Drums in a cage. Its frame is the block's outline, and the drums stand just under it. */
function drums(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  pallet(kit, block);
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [0.14, h - 0.1], [-z + 0.05, z - 0.3], 0.5);
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [h - 0.14, h - 0.09], [-z + 0.05, z - 0.05], 0.5);
  rim(kit, 'base', block, 0.055, 0.07);
  for (const [px, pz] of corners(x - 0.05, z - 0.05)) {
    slab(kit, 'base', [px - 0.05, px + 0.05], [0.1, h], [pz - 0.05, pz + 0.05]);
  }
  const [inX, inZ] = [l - 0.12 * sx, d - 0.12 * sz];
  const columns = Math.max(1, Math.round(inX / sx / 0.68));
  const rows = Math.max(1, Math.round(inZ / sz / 0.68));
  const r = Math.min(inX / columns / sx, inZ / rows / sz) / 2 - 0.012;
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const at = [((i + 0.5) / columns - 0.5) * inX, ((j + 0.5) / rows - 0.5) * inZ] as const;
      drum(kit, block, at, r, h - 0.025 - random.next() * 0.02);
    }
  }
  if (rows > 1) strapAlong(kit, block, 0, 0.07 * sz);
}

function drum(kit: Kit, block: CoverBlock, at: Spot, r: number, h: number): void {
  const paint = pick(block.random, PAINTS);
  for (const [y0, y1] of [
    [0.14, h * 0.52],
    [h * 0.55, h - 0.02],
  ] as const) {
    disc(kit, paint, block, at, r * 0.97, [y0, y1], { v: 0.95 });
  }
  ring(kit, paint, block, at, [r * 0.86, r], [h - 0.06, h]);
  disc(kit, paint, block, at, r * 0.86, [h - 0.05, h - 0.03]);
  const turn = block.random.next() * 6.3;
  const [out, { sx, sz }] = [r * 0.55, block];
  const bung = [at[0] + Math.cos(turn) * out * sx, at[1] + Math.sin(turn) * out * sz] as const;
  disc(kit, 'steel', block, bung, r * 0.16, [h - 0.04, h - 0.008], { sides: 8, v: 0.9 });
}

/** A loader's bed: planks across a steel frame on fat wheels, with a load of beams lashed to it. */
function bed(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  slab(kit, 'dark', [-x + 0.08, x - 0.08], [0.24, h - 0.16], [-z + 0.1, z - 0.1], 0.5);
  rim(kit, 'base', block, 0.07, 0.16);
  // Its planks, some paler than others.
  const planks = spaced(l - 0.16 * sx, 0.27 * sx, 2);
  const half = (l - 0.16 * sx) / planks.length / 2 - 0.014 * sx;
  for (const at of planks) {
    slab(
      kit,
      'plate',
      [at - half, at + half],
      [h - 0.14, h - 0.045],
      [-z + 0.07 * sz, z - 0.07 * sz],
      0.62 + random.next() * 0.4,
      0.012,
    );
  }
  for (const at of spaced(l, 1.2 * sx, 2)) {
    for (const side of [-1, 1]) {
      const edge = side * (z - 0.035 * sz);
      slab(
        kit,
        'steel',
        [at - 0.05 * sx, at + 0.05 * sx],
        [h - 0.02, h + 0.02],
        [edge - 0.03 * sz, edge + 0.03 * sz],
        0.9,
        0.01,
      );
    }
  }
  const load = l * 0.42;
  const from = (random.next() > 0.5 ? -1 : 1) * (x - 0.2 * sx - load / 2);
  const beams = spaced(d - 0.34 * sz, 0.2 * sz);
  const wide = (d - 0.34 * sz) / beams.length / 2 - 0.012 * sz;
  for (const at of beams) {
    const slip = (random.next() - 0.5) * 0.2 * sx;
    slab(
      kit,
      'base',
      [from - load / 2 + slip, from + load / 2 + slip],
      [h - 0.045, h + 0.01],
      [at - wide, at + wide],
      0.85 + random.next() * 0.2,
      0.02,
    );
  }
  for (const share of [-0.3, 0.3]) {
    const at = from + load * share;
    slab(
      kit,
      'ink',
      [at - 0.045 * sx, at + 0.045 * sx],
      [h, h + 0.03],
      [-z + 0.06 * sz, z - 0.06 * sz],
      1,
      0.008,
    );
  }
  onFront(kit, block, (across) => {
    if (block.end) {
      // The coupling, between two wheels seen from behind.
      slab(kit, 'steel', [-0.1, 0.1], [0.3, 0.46], [-0.1, -0.01], 0.8);
      for (const side of [-1, 1]) {
        const at = side * (across / 2 - 0.2);
        slab(kit, 'ink', [at - 0.11, at + 0.11], [0, 0.5], [-0.3, -0.04], 0.9, 0.05);
      }
      return;
    }
    for (const at of spaced(across - 0.5, 0.62, 2)) {
      kit.cyl('ink', [at, 0.27, -0.26], [at, 0.27, -0.05], 0.27, 0.25, 14);
      kit.cyl('steel', [at, 0.27, -0.08], [at, 0.27, -0.04], 0.12, 0.1, 8, { v: 0.7 });
    }
  });
}

/** Two or more containers side by side, each its own colour. */
function containers(kit: Kit, block: CoverBlock): void {
  const { depth: d, sz } = block;
  const rows = Math.max(2, Math.round(d / sz / 1.05));
  const own = (d - 0.03 * (rows - 1)) / rows;
  const first = Math.floor(block.random.next() * PAINTS.length);
  for (let i = 0; i < rows; i++) {
    const z = -d / 2 + own / 2 + i * (own + 0.03);
    kit.at([0, 0, z], 0, () =>
      containerOf(kit, { ...block, depth: own }, PAINTS[(first + i) % PAINTS.length]),
    );
  }
}

export const YARDS = {
  small: [cases, drums, container],
  long: [container, bed],
  large: [containers, cases],
} as const;
