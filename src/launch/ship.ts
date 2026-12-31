import { Color, Group } from 'three';
import type { Tuning } from '../config/tuning';
import { addMeshes, bake, type Baked } from '../models/bake';
import type { Point } from '../models/hull';
import { Kit } from '../models/kit';
import { B, P } from '../models/shapes';
import { Skin } from '../models/skin';
import { spread } from './curve';
import { BARREL } from './railKits';

/** How many model units one unit of the ship's own drawing is: it is about two thousand long. */
const SCALE = 20;
/** How far its flank is turned from the way the barrel points, so that it runs away into the distance. */
const TURNED = 0.62;
/** The barrels in its flank: yours is the first. */
const MOUTHS = 4;
const APART = 4.6;

const PAINT = 0x7f8488;
const tint = new Color();
const plain = { a: 0 } as const;
const slab = (w: number, h: number, d: number, x: number, y: number, z: number): Point[] =>
  B(w, h, d, { x, y, z });

/** One flank of the ship, seen for two seconds: x along it, y up, facing +z, with your barrel's mouth at the origin. */
function flank(): Baked {
  const kit = new Kit(51);
  // The body, and the belt of plates on it, above and below the row of barrels.
  kit.hull('dark', slab(124, 13, 10, -22, -6.5, -6.4), 0.4, plain);
  for (let i = 0; i < 13; i++) {
    const x = 34 - i * 9.4;
    const wide = 9.1 - spread(i, 1) * 0.8;
    const low = spread(i, 2) * 0.7;
    kit.hull(
      'base',
      B(wide, 4.6 + low, 1.6, { x, y: 1.5, z: -0.9 - spread(i, 3) * 0.5, td: 0.5, sz: -0.7 }),
      0.12,
      plain,
    );
    kit.hull(
      'base',
      B(wide - 0.4, 4.9, 1.9, { x: x + 0.3, y: -6.6, z: -1.6, td: 1.1, sz: 0.6 }),
      0.12,
      plain,
    );
    if (i % 2)
      kit.hull('light', slab(3.6 + low * 3, 1.2, 0.6, x - 1.4, 2.4 + low * 2, -0.1), 0.08, plain);
    if (i % 3 === 0) kit.hull('dark', slab(1.5, 7, 1.1, x + 4.6, 1.2, -0.6), 0.1, plain);
    // Small things on the plates, which give away how large it is.
    for (let j = 0; j < 9; j++) {
      const at = i * 9 + j;
      const up = spread(at, 5) > 0.45;
      kit.hull(
        'dark',
        slab(
          0.3 + spread(at, 6) * 1.3,
          0.16 + spread(at, 7) * 0.4,
          0.3,
          x + (spread(at, 8) - 0.5) * wide * 0.8,
          up ? 2 + spread(at, 9) * 2.8 : -5.6 + spread(at, 9) * 2.8,
          up ? 0 : -0.55,
        ),
        0.03,
        plain,
      );
    }
  }
  // The trench the barrels open in, with ribs across it.
  for (let i = 0; i < 30; i++)
    kit.hull('dark', slab(0.5, 3.1, 0.7, 36 - i * 4.05, -1.65, -1.25), 0.06, plain);
  // Decks above, stepped back, with towers and masts on them.
  kit.hull('base', slab(96, 2.6, 7, -26, 6.4, -6.4), 0.3, plain);
  for (const [x, w, h, d] of [
    [-14, 15, 4.4, 5],
    [-19, 8, 8.2, 4],
    [-46, 20, 3.6, 5],
    [-52, 7, 6.6, 4],
    [10, 12, 2.4, 5],
    [-72, 9, 5.4, 5],
  ] as const) {
    kit.hull('base', B(w, h, d, { x, y: 8.6, z: -6.4, tw: 0.78, td: 0.7 }), 0.2, plain);
  }
  for (const [x, h] of [
    [-20, 23],
    [-17.6, 19.4],
    [-52, 20],
    [-46, 16.6],
    [11, 15.6],
  ] as const) {
    kit.cyl('dark', [x, 9, -6.4], [x, h, -6.4], 0.2, 0.07, 6);
    kit.hull('dark', slab(1.9, 0.14, 0.14, x, h - 2.2, -6.4), 0.02, plain);
  }
  // Two gun houses on the edge, and a keel below.
  for (const x of [20, -34]) {
    kit.hull(
      'base',
      P(
        [
          [x - 2, 5.6],
          [x + 2, 5.6],
          [x + 1.5, 7.4],
          [x - 1.5, 7.4],
        ],
        -2.4,
        0.5,
        0.7,
      ),
      0.14,
      plain,
    );
    for (const s of [-0.5, 0.5])
      kit.cyl('steel', [x + s, 6.5, 0.2], [x + s, 7.1, 3.6], 0.15, 0.12, 8);
  }
  kit.hull('dark', B(90, 4, 6, { x: -20, y: -10.2, z: -6, tw: 1.2, td: 1.3 }), 0.3, plain);
  return bake(kit);
}

/** Its few lit windows: rows of small warm ones, some dark. */
function windows(): Baked {
  const kit = new Kit(52);
  for (const [x, y, z, n, salt] of [
    [-13, 9.7, -4.2, 22, 1],
    [-13.4, 10.7, -4.35, 18, 2],
    [-18, 14.2, -4.9, 9, 3],
    [-46, 10, -4.2, 26, 4],
    [7, 3.3, 0.42, 12, 5],
    [-27, 4.7, 0.05, 16, 6],
    [-58, 3.5, 0.3, 14, 7],
    [3, 2.15, 0.14, 16, 8],
    [-8.6, 2.3, 0.14, 20, 9],
    [-3, -4.3, 0.3, 14, 10],
    [9, -5.2, 0.3, 12, 11],
  ] as const) {
    for (let i = 0; i < n; i++) {
      if (spread(i, salt) < 0.6) continue;
      kit.hull('glow', slab(0.2, 0.09, 0.05, x + (i - n / 2) * 0.42, y, z), 0.01, plain);
    }
  }
  return bake(kit);
}

/** One barrel's mouth, along +z, in the ship's own units. */
function mouth(): Baked {
  const kit = new Kit(53);
  const r = BARREL.radius / SCALE;
  const turned = (
    role: 'base' | 'steel' | 'dark',
    line: readonly (readonly [number, number])[],
  ): void => void kit.at([0, 0, 0], [Math.PI / 2, 0, 0], () => kit.lathe(role, line, 10));
  turned('dark', [
    [r * 0.96, -2.4],
    [r * 0.98, 0.66],
  ]);
  turned('base', [
    [r * 1.9, -2.2],
    [r * 1.7, 0.1],
    [r * 1.42, 0.5],
  ]);
  turned('steel', [
    [r * 1.42, 0.5],
    [r * 1.34, 0.7],
    [r * 0.98, 0.7],
  ]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    kit.at([Math.cos(a) * r * 1.62, Math.sin(a) * r * 1.62, -0.1], [0, 0, a], () =>
      kit.hull('base', B(0.36, 0.42, 1.2), 0.05, plain),
    );
  }
  return bake(kit);
}

/** The rings in your barrel's mouth, as far in as can be seen from outside. */
function throat(): Baked {
  const kit = new Kit(54);
  const r = BARREL.radius / SCALE;
  for (const deep of [0.35, 0.8, 1.35]) {
    kit.at([0, 0, -deep], [Math.PI / 2, 0, 0], () =>
      kit.lathe(
        'glow',
        [
          [r * 0.97, 0],
          [r * 0.95, 0.05],
          [r * 0.84, 0],
          [r * 0.95, -0.01],
        ],
        10,
      ),
    );
  }
  return bake(kit);
}

/** The ship, from outside: its mouth for your barrel at the root's origin, which points along +z. */
export class Ship {
  readonly root = new Group();
  private readonly paint = new Skin();
  private readonly lit = new Skin();
  private readonly cold = new Skin();
  private readonly shapes: readonly Baked[];

  constructor(private readonly side: 1 | -1) {
    this.shade(1);
    this.lit.glow = 1;
    this.cold.glow = 1;
    const [hull, panes, tube, deep] = (this.shapes = [flank(), windows(), mouth(), throat()]);
    const body = new Group();
    body.rotation.y = side * TURNED;
    // It runs away to the side the camera is not on.
    const drawn = new Group();
    drawn.scale.set(side, 1, 1);
    drawn.position.z = -0.2;
    body.add(drawn);
    const plainly = { shadow: false, decals: false };
    addMeshes(hull, this.paint, drawn, plainly);
    addMeshes(panes, this.lit, drawn, plainly);
    for (let i = 0; i < MOUTHS; i++) {
      const at = new Group();
      at.position.set(-i * APART * side, 0, 0.35).applyAxisAngle(at.up, side * TURNED);
      addMeshes(tube, this.paint, at, plainly);
      if (i === 0) addMeshes(deep, this.cold, at, plainly);
      this.root.add(at);
    }
    this.root.add(body);
    this.root.scale.setScalar(SCALE);
  }

  /** Lights the mouth of the barrel: `charge` is how bright the rings in it are. */
  pose(charge: number, look: Tuning['launchLight']): void {
    this.lit.setOwnLight(look.lampColour, 1);
    this.lit.glow = Math.min(1, look.windows);
    this.lit.heat = look.windows;
    this.cold.setOwnLight(look.ringColour, look.ringBar * 0.31);
    this.cold.heat = charge;
  }

  /** Against the sun it is a shape and a few windows: `share` is how much of its paint shows. */
  shade(share: number): void {
    this.paint.setTint(tint.set(PAINT).multiplyScalar(share));
  }

  /** Puts it where it is seen from the pose: `x`, `y`, `z` of the mouth. */
  stand(x: number, y: number, z: number): void {
    this.root.position.set(x * this.side, y, z);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const skin of [this.paint, this.lit, this.cold]) skin.dispose();
    for (const { geometry } of this.shapes) geometry.dispose();
  }
}
