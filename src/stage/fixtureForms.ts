import type { Kit } from '../models/kit';
import { B, P, oct } from '../models/shapes';
import { boxesAlong, SHADE, type BlockSize } from './blocks';

/**
 * What stands in a run's rooms besides walls and cover: doors, the salvage
 * bay's bench and stands, and the lift. Each is drawn at the blocks' own
 * scale (see BLOCK_SCALE), about its middle, with its foot at 0. What lights
 * up when it matters is in the accent and glow roles, so its skin can light it.
 */

const TAU = Math.PI * 2;

/** How wide a door's posts are. */
const POST = 0.2;

/** A doorway: a hole `length` long in a wall that runs along x (`long`) or z. */
export interface DoorSize {
  readonly length: number;
  readonly height: number;
  readonly thick: number;
  readonly long: boolean;
}

/** The posts either side of a doorway, and the sill its door sinks into. */
export function addDoorFrame(kit: Kit, { length, height: h, thick, long }: DoorSize): void {
  const box = boxesAlong(long);
  const half = length / 2;
  for (const side of [-1, 1]) {
    const from = side < 0 ? -half : half - POST;
    kit.hull('light', box(from, from + POST, thick + 0.12, 0, h + 0.05), 0.045, {
      a: 0.1,
      v: SHADE.top,
    });
    // A lamp let into the top of each post.
    const lamp = from + POST / 2;
    kit.hull('glow', box(lamp - 0.035, lamp + 0.035, thick * 0.62, h + 0.03, 0.04), 0.01, { a: 0 });
  }
  kit.hull('dark', box(-half + POST, half - POST, thick * 0.9, 0, 0.03), 0.01, {
    a: 0,
    v: SHADE.foot,
  });
  for (const rail of [-1, 1]) {
    const shift = (rail * thick) / 3;
    const [x, z] = long ? [0, shift] : [shift, 0];
    kit.at([x, 0.02, z], 0, () =>
      kit.hull('steel', box(-half + POST, half - POST, 0.05, 0, 0.03), 0.01, { a: 0, v: 0.4 }),
    );
  }
}

/** The door: a slab as high as the wall, which sinks into its sill to open. */
export function addDoorLeaf(kit: Kit, { length, height: h, thick, long }: DoorSize): void {
  const box = boxesAlong(long);
  const half = length / 2 - POST;
  const deep = thick * 0.78;
  kit.hull('base', box(-half, half, deep, 0, h - 0.05), 0.04, { a: 0.3, v: SHADE.body });
  // Teeth along the top, lit while it is shut.
  const teeth = Math.max(3, Math.round((half * 2) / 0.36));
  const step = (half * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const from = -half + i * step;
    kit.hull(
      i % 2 === 0 ? 'accent' : 'dark',
      box(from + 0.02, from + step - 0.02, deep * 0.8, h - 0.09, 0.07),
      0.012,
      { a: 0, v: i % 2 === 0 ? 1 : SHADE.trim },
    );
  }
  if (!long) return;
  // Only a door in the north wall shows its face.
  for (const side of [-1, 1]) {
    kit.hull(
      'dark',
      B(half * 0.8, h * 0.52, 0.05, { x: side * half * 0.5, y: h * 0.16, z: deep / 2 }),
      0.02,
      { a: 0, v: SHADE.foot },
    );
  }
  kit.hull('glow', B(half * 1.7, 0.035, 0.05, { y: h * 0.78, z: deep / 2 + 0.01 }), 0.008, {
    a: 0,
  });
}

/** The salvage bay's bench: a workbench under a gantry, whose arms reach over whoever stands at it. */
export function addBench(kit: Kit, { width: w, height: h, depth: d }: BlockSize): void {
  const top = h * 0.72;
  kit.hull('dark', B(w - 0.1, 0.14, d - 0.1, { y: 0 }), 0.03, { a: 0, v: SHADE.foot });
  kit.hull('base', B(w - 0.12, top - 0.22, d - 0.12, { y: 0.1 }), 0.04, { a: 0.2, v: SHADE.body });
  kit.hull('light', B(w, 0.14, d, { y: top - 0.14 }), 0.045, { a: 0.1, v: SHADE.top });
  // The lit well in its top, where a part would lie.
  kit.hull('dark', B(w * 0.62, 0.03, d * 0.56, { y: top }), 0.012, { a: 0, v: SHADE.trim });
  kit.hull('glow', B(w * 0.54, 0.02, 0.05, { y: top + 0.025, z: d * 0.17 }), 0.006, { a: 0 });
  kit.hull('glow', B(w * 0.54, 0.02, 0.05, { y: top + 0.025, z: -d * 0.17 }), 0.006, { a: 0 });
  // The gantry over it, with a tool hanging from its beam.
  kit.both(() => {
    kit.hull('accent', B(0.16, h + 0.55, 0.3, { x: w / 2 - 0.14, y: 0 }), 0.04, { a: 0.2, v: 0.9 });
    kit.cyl('steel', [w / 2 - 0.14, h * 0.4, 0.16], [w / 2 - 0.14, h * 1.25, 0.16], 0.035);
  });
  kit.hull('light', B(w - 0.1, 0.18, 0.26, { y: h + 0.45 }), 0.04, { a: 0.2, v: SHADE.body });
  kit.cyl('dark', [0.3, h + 0.5, 0], [0.3, h + 0.12, 0], 0.11, 0.08, 16);
  kit.cyl('glow', [0.3, h + 0.14, 0], [0.3, h + 0.06, 0], 0.05, 0.02, 12);
  kit.tube(
    'dark',
    [
      [-w / 2 + 0.2, h + 0.5, 0.14],
      [-0.4, h + 0.3, 0.2],
      [0.24, h + 0.42, 0.12],
    ],
    0.035,
  );
  for (const x of [-0.3, 0.3]) {
    kit.at([x * w, top * 0.5, d / 2 - 0.05], 0, () => kit.vent(0.4, 0.2, 3));
  }
}

/** The bench's height over its block, for what must clear it. */
export const STAND_HEIGHT = 0.26;

/** One of the salvage bay's stands: a low round plinth with a lit rim. */
export function addStand(kit: Kit, radius: number): void {
  kit.lathe('dark', [
    [0, 0],
    [radius, 0],
    [radius, 0.08],
    [radius * 0.92, 0.12],
    [radius * 0.92, 0.12],
    [0, 0.12],
  ]);
  kit.hull(
    'base',
    turnedUp(oct(radius * 0.66, radius * 0.66, radius * 0.22), 0.1, STAND_HEIGHT),
    0.03,
    { a: 0.2, v: SHADE.top },
  );
  kit.lathe('glow', [
    [radius * 0.97, 0.085],
    [radius * 0.97, 0.115],
    [radius * 0.9, 0.125],
    [radius * 0.9, 0.095],
  ]);
}

/** The lift: a round hatch flush with the floor, in quarters, with lights round its edge. */
export function addLift(kit: Kit, radius: number): void {
  kit.lathe(
    'light',
    [
      [radius * 0.93, 0],
      [radius * 0.93, 0.05],
      [radius * 1.04, 0.05],
      [radius * 1.06, 0],
    ],
    56,
    { v: SHADE.trim },
  );
  kit.lathe(
    'dark',
    [
      [0, 0.018],
      [radius * 0.94, 0.018],
    ],
    56,
    { v: SHADE.foot },
  );
  for (let i = 0; i < 4; i++) {
    const turn = (i / 4) * TAU + TAU / 8;
    kit.at(
      [Math.sin(turn) * radius * 0.06, 0, Math.cos(turn) * radius * 0.06],
      [0, turn, 0],
      () => {
        const r = radius * 0.8;
        kit.hull(
          'base',
          turnedUp(
            [
              [0, -0.02],
              [r * 0.7, -r * 0.66],
              [r * 0.4, -r * 0.94],
              [-r * 0.4, -r * 0.94],
              [-r * 0.7, -r * 0.66],
            ],
            0.015,
            0.045,
          ),
          0.012,
          { a: 0.3, v: SHADE.top },
        );
      },
    );
  }
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * TAU;
    kit.at(
      [Math.sin(turn) * radius * 0.88, 0.02, Math.cos(turn) * radius * 0.88],
      [0, turn, 0],
      () => kit.hull('glow', B(radius * 0.2, 0.03, 0.045), 0.008, { a: 0 }),
    );
  }
}

/** A flat outline standing from one height to another, seen from above. */
function turnedUp(outline: readonly (readonly [number, number])[], from: number, to: number) {
  return P(outline, from, to, 1).map(([x, y, z]): [number, number, number] => [x, z, -y]);
}
