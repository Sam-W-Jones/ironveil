import type { Kit } from '../models/kit';
import type { Role } from '../models/roles';
import {
  bolts,
  disc,
  onFront,
  PAINTS,
  pick,
  rim,
  ring,
  slab,
  spaced,
  type CoverBlock,
  type Span,
} from './coverParts';

/** What fed the Middle Halls' machines: pipes, roller tables and switch cabinets, all long and thin. */

/** Pipes on a frame: their flanges reach the lid's height, and the frame's rails are its edge. */
export function pipes(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [h - 0.42, h - 0.34], [-z + 0.05, z - 0.05], 0.5);
  rim(kit, 'base', block, 0.055, 0.12);
  const inside = d - 0.14 * sz;
  const rows = spaced(inside, 0.42 * sz);
  const r = Math.min(inside / rows.length / 2 - 0.035, 0.24);
  const y = h - 0.03 - r;
  for (const at of spaced(l - 0.3, 1.5 * sx, 2)) {
    slab(kit, 'base', [at - 0.06, at + 0.06], [0, h - 0.02 - r], [-z + 0.03, z - 0.03]);
  }
  rows.forEach((at, j) => {
    const role: Role = random.next() > 0.6 ? 'steel' : pick(random, PAINTS);
    const v = role === 'steel' ? 0.75 : 1;
    kit.cyl(role, [-x + 0.04, y, at], [x - 0.04, y, at], r, r, 14, { v });
    const slip = (random.next() - 0.5) * 0.5 * sx;
    for (const joint of spaced(l - 0.4 * sx, 1.35 * sx)) {
      const middle = Math.max(-x + 0.12, Math.min(x - 0.12, joint + slip));
      for (const flange of [middle - 0.032, middle + 0.032]) {
        const [from, to] = [flange - 0.026, flange + 0.026];
        kit.cyl('base', [from, y, at], [to, y, at], r + 0.032, r + 0.032, 14, { v: 1.15 });
      }
    }
    if (j === rows.length >> 1)
      valve(kit, block, [(random.next() - 0.5) * l * 0.6, at], Math.min(0.2, r * 1.1));
  });
  onFront(kit, block, (wide) => {
    const half = wide / 2 - 0.05;
    if (!block.end)
      kit.cyl('steel', [-half, 0.3, -0.16], [half, 0.3, -0.16], 0.09, 0.09, 12, { v: 0.6 });
    for (const at of block.end ? rows : []) {
      kit.cyl('base', [at, y, -0.03], [at, y, 0], r + 0.02, r + 0.02, 14);
      kit.cyl('steel', [at, y, 0], [at, y, 0.012], r * 0.5, r * 0.5, 10, { v: 0.8 });
    }
  });
}

/** A valve's wheel over a pipe. */
function valve(kit: Kit, block: CoverBlock, at: readonly [number, number], r: number): void {
  const { height: h, sx, sz } = block;
  ring(kit, 'accent', block, at, [r * 0.78, r], [h - 0.01, h + 0.03], { sides: 18, v: 1.2 });
  disc(kit, 'steel', block, at, r * 0.22, [h - 0.05, h + 0.03], { sides: 8, v: 0.8 });
  for (const turn of [0.4, 0.4 + Math.PI / 2]) {
    const [cos, sin] = [Math.cos(turn) * r * 0.85 * sx, Math.sin(turn) * r * 0.85 * sz];
    const y = h + 0.01;
    kit.cyl(
      'accent',
      [at[0] - cos, y, at[1] - sin],
      [at[0] + cos, y, at[1] + sin],
      0.018,
      0.018,
      5,
    );
  }
}

/** A roller table: steel rollers between two rails, with its drive at one end and a plate left on it. */
export function rollers(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  const paint = pick(random, PAINTS);
  slab(kit, 'dark', [-x + 0.06, x - 0.06], [h - 0.36, h - 0.24], [-z + 0.06, z - 0.06], 0.5);
  rim(kit, paint, block, 0.085, 0.26);
  const drive = Math.min(l * 0.28, 0.62 * sx);
  const side = random.next() > 0.5 ? 1 : -1;
  const near = side * (x - drive);
  motor(kit, block, paint, side > 0 ? [near, x] : [-x, near]);
  const run = l - drive - 0.09 * sx;
  const middle = (-side * (drive - 0.09 * sx)) / 2;
  const deep = z - 0.06 * sz;
  for (const at of spaced(run, 0.235 * sx)) {
    const roller = (): void =>
      kit.cyl('steel', [0, 0, -deep], [0, 0, deep], 0.095, 0.095, 10, { v: 0.72 });
    kit.at([middle + at, h - 0.12, 0], 0, roller, [sx, 1, 1]);
  }
  if (run > 1.6 * sx) {
    const at = middle + (random.next() - 0.5) * run * 0.4;
    const across = [at - 0.42 * sx, at + 0.42 * sx] as const;
    slab(kit, 'base', across, [h - 0.03, h + 0.02], [-z + 0.17 * sz, z - 0.15 * sz], 1.1, 0.015);
    disc(kit, 'dark', block, [at, 0], 0.13, [h + 0.01, h + 0.024], { sides: 16, v: 0.6 });
  }
  onFront(kit, block, (wide) => {
    for (const at of spaced(wide - 0.3, 1.1, 2)) {
      slab(kit, 'base', [at - 0.06, at + 0.06], [0, h - 0.24], [-0.14, -0.04]);
    }
    for (const at of block.end ? [] : spaced(run, 0.47)) {
      const x0 = middle + at;
      kit.cyl('steel', [x0, h - 0.13, -0.005], [x0, h - 0.13, 0.012], 0.045, 0.045, 6, { v: 0.7 });
    }
  });
}

/** A roller table's drive: a housing across it, with a vent in its lid. */
function motor(
  kit: Kit,
  { height: h, depth: d, sx, sz }: CoverBlock,
  paint: Role,
  [from, to]: Span,
): void {
  const [middle, half] = [(from + to) / 2, (to - from) * 0.3];
  slab(kit, paint, [from, to], [h - 0.28, h + 0.01], [-d / 2, d / 2], 1, 0.05);
  slab(
    kit,
    'dark',
    [middle - half, middle + half],
    [h, h + 0.016],
    [-d * 0.28, d * 0.28],
    0.7,
    0.008,
  );
  for (const at of spaced(d * 0.5, 0.12 * sz, 2)) {
    const across = [middle - half + 0.02 * sx, middle + half - 0.02 * sx] as const;
    slab(kit, paint, across, [h + 0.01, h + 0.03], [at - 0.02 * sz, at + 0.02 * sz], 1.1, 0.008);
  }
}

/** A row of switch cabinets, a cable tray along their back. */
export function cabinets(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  const paint = pick(random, PAINTS);
  slab(kit, 'dark', [-x + 0.03, x - 0.03], [0, h - 0.12], [-z + 0.03, z - 0.05], 0.6);
  const units = spaced(l, 0.82 * sx);
  const half = l / units.length / 2;
  units.forEach((at, i) => {
    const from = at - half + (i ? 0.012 * sx : 0);
    const to = at + half - (i < units.length - 1 ? 0.012 * sx : 0);
    const top = h - random.next() * 0.02;
    slab(kit, paint, [from, to], [h - 0.2, top], [-z, z], 0.9 + random.next() * 0.2, 0.03);
    // Every other one is vented, and the rest have a lid screwed down.
    const [a, b] = [from + 0.12 * sx, to - 0.12 * sx];
    if (i % 2) {
      slab(kit, paint, [a, b], [h - 0.01, h + 0.014], [-z * 0.18, z * 0.78], 1.1, 0.012);
      bolts(
        kit,
        block,
        [
          [a + 0.06, z * 0.68],
          [b - 0.06, -z * 0.08],
        ],
        h + 0.01,
        0.024,
      );
      return;
    }
    for (const slot of spaced(d * 0.42, 0.105 * sz, 2)) {
      const middle = z * 0.3 + slot;
      const across = [middle - 0.022 * sz, middle + 0.022 * sz] as const;
      slab(kit, 'dark', [a, b], [h - 0.01, h + 0.006], across, 0.45, 0.004);
    }
  });
  const tray = -z + 0.16 * sz;
  const across = [tray - 0.1 * sz, tray + 0.1 * sz] as const;
  slab(kit, 'dark', [-x + 0.02, x - 0.02], [h - 0.02, h + 0.004], across, 0.7, 0.006);
  for (const [k, share] of [-0.055, 0, 0.055].entries()) {
    const at = tray + share * sz;
    const [role, v] = k === 1 ? (['steel', 0.6] as const) : (['ink', 1.2] as const);
    kit.cyl(role, [-x + 0.03, h, at], [x - 0.03, h, at], 0.024, 0.024, 6, { v });
  }
  onFront(kit, block, (wide) => {
    const reach = block.end ? wide / 2 : half;
    for (const at of block.end ? [0] : units) {
      slab(
        kit,
        paint,
        [at - reach + 0.05, at + reach - 0.05],
        [0.1, h - 0.24],
        [-0.05, -0.01],
        0.95,
        0.02,
      );
      slab(
        kit,
        'dark',
        [at - reach * 0.5, at + reach * 0.35],
        [0.5, 0.64],
        [-0.02, -0.004],
        0.5,
        0.006,
      );
      slab(
        kit,
        'steel',
        [at + reach * 0.6, at + reach * 0.72],
        [0.34, 0.56],
        [-0.02, 0.01],
        0.8,
        0.008,
      );
    }
  });
}
