import type { Kit } from '../models/kit';
import type { Role } from '../models/roles';
import { cabinets, pipes, rollers } from './coverFormsLines';
import {
  bolts,
  circle,
  corners,
  disc,
  lidWithWell,
  onFront,
  PAINTS,
  pick,
  rim,
  ring,
  round,
  slab,
  spaced,
  type CoverBlock,
} from './coverParts';

/**
 * The Middle Halls' cover: machines that made other machines. What fed them,
 * which is long and thin, is in coverFormsLines.ts.
 */

/** What a machine stands on, and the housing under its lid. */
function housing(kit: Kit, block: CoverBlock, paint: Role, top: number): void {
  const [x, z] = [block.length / 2, block.depth / 2];
  slab(kit, 'dark', [-x + 0.02, x - 0.02], [0, 0.12], [-z + 0.02, z - 0.02], 0.8);
  slab(kit, paint, [-x + 0.06, x - 0.06], [0.1, top], [-z + 0.06, z - 0.06]);
}

/** A press: a heavy head on four columns, and the ram that comes down through it. A broad one has several in a row. */
function press(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  const paint = pick(random, PAINTS);
  housing(kit, block, 'base', h - 0.3);
  slab(kit, paint, [-x, x], [h - 0.26, h - 0.05], [-z, z], 1, 0.06);
  const heads = Math.max(1, Math.round(l / sx / (d / sz)));
  const own = l / heads;
  for (let i = 0; i < heads; i++) {
    // Thick webs between the heads hold them stiff.
    const web = -x + i * own;
    if (i) slab(kit, paint, [web - 0.06, web + 0.06], [h - 0.06, h + 0.01], [-z + 0.1, z - 0.1]);
    ram(kit, block, web + own / 2, Math.min(own / sx, d / sz) * 0.3);
  }
  const [cx, cz] = [x - 0.17 * sx, z - 0.17 * sz];
  for (const at of cx > 0.3 && cz > 0.3 ? corners(cx, cz) : []) {
    disc(kit, 'dark', block, at, 0.13, [h - 0.06, h - 0.03], { sides: 12 });
    disc(kit, 'steel', block, at, 0.095, [h - 0.03, h + 0.035], { sides: 6, flat: true, v: 0.9 });
  }
  onFront(kit, block, (wide) => {
    // The gap the ram closes, with the platen in it.
    const half = wide / 2;
    slab(kit, 'dark', [-half + 0.2, half - 0.2], [0.24, h - 0.34], [-0.07, -0.05], 0.4, 0.01);
    slab(kit, 'steel', [-half + 0.26, half - 0.26], [0.24, 0.34], [-0.07, -0.02], 0.8, 0.015);
    for (const at of [-half + 0.14, half - 0.14]) {
      kit.cyl('steel', [at, 0.12, -0.02], [at, h - 0.26, -0.02], 0.055, 0.055, 10, { v: 0.8 });
    }
  });
}

/** The top of a press's ram: a flange with a ring of bolts round a steel piston. */
function ram(kit: Kit, block: CoverBlock, x: number, r: number): void {
  const h = block.height;
  const at = [x, 0] as const;
  disc(kit, 'dark', block, at, r * 1.18, [h - 0.06, h - 0.045], { sides: 24 });
  ring(kit, 'base', block, at, [r * 0.64, r], [h - 0.05, h], { sides: 24 });
  disc(kit, 'steel', block, at, r * 0.5, [h - 0.05, h + 0.02], { v: 0.7 });
  ring(kit, 'steel', block, at, [r * 0.2, r * 0.32], [h + 0.01, h + 0.035], { v: 0.8 });
  bolts(kit, block, circle(block, at, r * 0.82, 8), h - 0.005, Math.max(0.025, r * 0.075));
}

/** A tank standing in a frame, its domed top just under the frame's. */
function tank(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  const paint = pick(random, PAINTS);
  slab(kit, 'dark', [-x + 0.04, x - 0.04], [0, 0.12], [-z + 0.04, z - 0.04], 0.8);
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [h - 0.16, h - 0.1], [-z + 0.05, z - 0.05], 0.7);
  rim(kit, 'base', block, 0.07, 0.12);
  for (const [px, pz] of corners(x - 0.07, z - 0.07)) {
    slab(kit, 'base', [px - 0.07, px + 0.07], [0, h - 0.02], [pz - 0.07, pz + 0.07]);
  }
  const [inX, inZ] = [l - 0.16 * sx, d - 0.16 * sz];
  const rows = Math.max(1, Math.round(inZ / sz / (inX / sx)));
  const r = Math.min(inX / sx, inZ / rows / sz) / 2;
  // It is as broad as its frame, so in one that is not square it is oval.
  const full = { ...block, sx: inX / 2 / r, sz: inZ / rows / 2 / r };
  for (let j = 0; j < rows; j++) {
    const at = [0, ((j + 0.5) / rows - 0.5) * inZ] as const;
    vessel(kit, full, at, r, paint);
    // A pipe from its neck to the frame.
    const side = random.next() > 0.5 ? 1 : -1;
    const [y, joint] = [h - 0.03, side * r * 0.64 * sx];
    kit.cyl('steel', [0, y, at[1]], [side * (x - 0.05), y, at[1]], 0.045, 0.045, 8, { v: 0.7 });
    kit.cyl('base', [joint, y, at[1]], [joint + side * 0.1, y, at[1]], 0.075, 0.075, 10);
    disc(kit, 'steel', block, at, r * 0.24, [h - 0.02, h + 0.035], { sides: 16, v: 0.7 });
    bolts(kit, block, circle(block, at, r * 0.36, 6), h - 0.02, 0.025);
  }
}

/** A tank standing on end: straight sides, a rounded shoulder, and a weld round its top. */
function vessel(
  kit: Kit,
  block: CoverBlock,
  at: readonly [number, number],
  r: number,
  paint: Role,
): void {
  const h = block.height;
  const steps = [
    0.97,
    0.12,
    0.97,
    h - 0.24,
    1,
    h - 0.2,
    0.96,
    h - 0.12,
    0.86,
    h - 0.07,
    0.7,
    h - 0.045,
  ];
  steps.push(0.44, h - 0.025, 0, h - 0.02);
  const outline = Array.from(
    { length: steps.length / 2 },
    (_, i) => [steps[i * 2] * r, steps[i * 2 + 1]] as const,
  );
  round(kit, paint, block, at, outline, 28);
  ring(kit, 'base', block, at, [r * 0.64, r * 0.7], [h - 0.06, h - 0.028], { sides: 28 });
}

/** A cooler: a fan in a housing, still, under a guard. */
function cooler(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const paint = pick(random, PAINTS);
  housing(kit, block, paint, h - 0.2);
  const rows = Math.max(1, Math.round(d / sz / (l / sx)));
  const own = d / rows;
  for (let j = 0; j < rows; j++) {
    const at = [0, -d / 2 + (j + 0.5) * own] as const;
    const r = Math.min(l / sx, own / sz) / 2 - 0.1;
    lidWithWell(kit, paint, block, at, [l, own], r, h - 0.13);
    disc(kit, 'dark', block, at, r, [h - 0.15, h - 0.13], { sides: 24, v: 0.5 });
    fan(kit, block, at, r);
    const [bx, bz] = [l / 2 - 0.1 * sx, own / 2 - 0.1 * sz];
    bolts(
      kit,
      block,
      corners(bx, bz).map(([x, z]) => [x, z + at[1]] as const),
      h,
      0.035,
    );
  }
  onFront(kit, block, (wide) => {
    for (const at of spaced(wide - 0.2, 0.75)) {
      const half = Math.min(0.3, (wide - 0.3) / 2);
      slab(kit, 'dark', [at - half, at + half], [0.24, 0.66], [-0.07, -0.045], 0.5, 0.01);
      for (let i = 0; i < 4; i++) {
        const y = 0.28 + i * 0.095;
        slab(
          kit,
          'base',
          [at - half + 0.03, at + half - 0.03],
          [y, y + 0.04],
          [-0.06, -0.02],
          0.9,
          0.01,
        );
      }
    }
  });
}

/** Still blades round a hub, and the guard over them. */
function fan(kit: Kit, block: CoverBlock, [x, z]: readonly [number, number], r: number): void {
  const { height: h, random, sx, sz } = block;
  const first = random.next();
  for (let i = 0; i < 7; i++) {
    kit.at(
      [x, h - 0.09, z],
      0,
      () => {
        kit.at([0, 0, 0], [0, (-(i + first) / 7) * Math.PI * 2, 0], () => {
          kit.at([r * 0.58, 0, 0], [0.42, 0, 0], () =>
            slab(
              kit,
              'base',
              [-r * 0.34, r * 0.34],
              [-0.01, 0.012],
              [-r * 0.2, r * 0.2],
              0.42,
              0.008,
            ),
          );
        });
      },
      [sx, 1, sz],
    );
  }
  disc(kit, 'base', block, [x, z], r * 0.26, [h - 0.12, h - 0.01], { sides: 16 });
  for (const at of [r * 0.62, r])
    ring(kit, 'steel', block, [x, z], [at - 0.012, at + 0.012], [h - 0.02, h], {
      sides: 28,
      v: 0.7,
    });
  for (const turn of [0.785, -0.785]) {
    const [cos, sin] = [Math.cos(turn) * r * sx, Math.sin(turn) * r * sz];
    kit.cyl('steel', [x - cos, h - 0.01, z - sin], [x + cos, h - 0.01, z + sin], 0.014, 0.014, 5, {
      v: 0.7,
    });
  }
}

/** Tanks lying side by side in a cradle, banded to it, with a walkway of slats between them. */
function vessels(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [0, 0.3], [-z + 0.05, z - 0.05], 0.6);
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [h - 0.3, h - 0.24], [-z + 0.05, z - 0.05], 0.5);
  rim(kit, 'base', block, 0.075, 0.14);
  const rows = Math.max(1, Math.round(d / sz / 0.95));
  const walk = rows > 1 ? 0.2 * sz : 0;
  const own = (d - 0.17 * sz - walk * (rows - 1)) / rows;
  const first = Math.floor(random.next() * PAINTS.length);
  for (let j = 0; j < rows; j++) {
    const at = -d / 2 + 0.085 * sz + own / 2 + j * (own + walk);
    const reach = x - 0.11 * sx;
    lying(kit, PAINTS[(first + j) % PAINTS.length], [at, own], reach, h - 0.012, sx);
    const hatch = [(random.next() - 0.5) * reach, at] as const;
    disc(kit, 'steel', block, hatch, 0.15, [h - 0.06, h + 0.03], { sides: 16, v: 0.7 });
    if (j === rows - 1) continue;
    const across = [at + own / 2 - 0.02, at + own / 2 + walk + 0.02] as const;
    for (const slat of spaced(l - 0.2 * sx, 0.13 * sx)) {
      slab(
        kit,
        'base',
        [slat - 0.03 * sx, slat + 0.03 * sx],
        [h - 0.05, h - 0.02],
        across,
        0.9,
        0.008,
      );
    }
  }
  onFront(kit, block, (wide) => {
    for (const at of spaced(wide - 0.2, 1.1, 2)) {
      slab(kit, 'base', [at - 0.07, at + 0.07], [0, h - 0.12], [-0.12, -0.03]);
    }
  });
}

/** One of them: its top at `top`, reaching `reach` either way along x, `own` wide about z = `at`, with bands round it. */
function lying(
  kit: Kit,
  paint: Role,
  [at, own]: readonly [number, number],
  reach: number,
  top: number,
  sx: number,
): void {
  const r = 0.4;
  const cap = Math.min(0.42, reach * 0.4);
  const half = [
    [r, reach - cap],
    [r * 0.82, reach - cap * 0.42],
    [r * 0.5, reach - cap * 0.12],
    [0, reach],
  ] as const;
  const back = half.map(([out, y]) => [out, -y] as const).reverse();
  const turned = (x: number, draw: () => void): void => {
    kit.at([x, top - r, at], [0, 0, -Math.PI / 2], draw, [1, 1, own / 2 / r]);
  };
  turned(0, () => kit.lathe(paint, [...back, ...half], 24));
  const [wide, out] = [0.05 * sx, r + 0.022];
  for (const x of spaced((reach - cap) * 2, 1.15 * sx, 2)) {
    turned(x, () =>
      kit.lathe(
        'base',
        [
          [r, -wide],
          [out, -wide],
          [out, wide],
          [r, wide],
        ],
        24,
        { v: 1.1 },
      ),
    );
  }
}

export const HALLS = {
  small: [press, tank, cooler],
  long: [pipes, rollers, cabinets],
  large: [vessels, press],
} as const;
