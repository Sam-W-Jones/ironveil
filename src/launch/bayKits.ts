import { bake, type Baked } from '../models/bake';
import { Kit } from '../models/kit';
import type { Point } from '../models/hull';
import { B } from '../models/shapes';

/**
 * The pieces of the launch bay, each drawn once in a Kit as every model is:
 * the deck round the hatch, the hatch's two leaves, a gantry tower, a clamp's
 * body, a lamp and a hoist. Lengths are in model units, of which a mech stands
 * about ten tall, y up. Pieces that move are drawn at their own origin.
 */

/** How far the hatch's seam is from the middle when it is shut, and how big the hole is. */
export const HATCH = { halfWidth: 4.6, halfDepth: 4.4, deck: 3 } as const;

const draw = (seed: number, make: (kit: Kit) => void): Baked => {
  const kit = new Kit(seed);
  make(kit);
  return bake(kit);
};

/** A box standing on `y`, for a plate. */
const slab = (w: number, h: number, d: number, x: number, y: number, z: number): Point[] =>
  B(w, h, d, { x, y, z });

/** The deck round the hatch: four slabs a long drop deep, a raised lip on the hole's edge and painted guide lines. */
export function deck(): Baked {
  return draw(11, (kit) => {
    const { halfWidth: hw, halfDepth: hd, deck: depth } = HATCH;
    const far = 20;
    kit.both((side) => {
      kit.hull('base', slab(far - hw, depth, 2 * far, side * ((far + hw) / 2), -depth, 0), 0.05, {
        a: 0.5,
        v: 0.82,
      });
    });
    for (const z of [-1, 1]) {
      kit.hull('base', slab(2 * hw, depth, far - hd, 0, -depth, z * ((far + hd) / 2)), 0.05, {
        a: 0.5,
        v: 0.82,
      });
      // A raised lip along the edge of the hole, and a darker one over it.
      kit.hull('steel', slab(2 * hw + 0.8, 0.22, 0.4, 0, 0, z * (hd + 0.2)), 0.03, { a: 9 });
    }
    kit.both((side) => {
      kit.hull('steel', slab(0.4, 0.22, 2 * hd, side * (hw + 0.2), 0, 0), 0.03, { a: 9 });
      // Guide lines painted from the hatch to the edge of the picture.
      kit.hull('plate', slab(0.16, 0.03, far - hd, side * 2.2, 0, (far + hd) / 2), 0.01, { a: 9 });
    });
    // Hazard blocks along the front lip, where the mech will drop.
    for (let i = -3; i <= 3; i++) {
      kit.hull('accent', slab(0.8, 0.05, 0.5, i * 1.15, 0, hd + 0.75), 0.01, { a: 9 });
    }
  });
}

/** One leaf of the hatch, drawn for +x: it shuts against the seam at x = 0 and slides outward. */
export function leaf(mirror: 1 | -1): Baked {
  return draw(12, (kit) => {
    const { halfWidth: hw, halfDepth: hd } = HATCH;
    kit.at(
      [0, 0, 0],
      0,
      () => {
        kit.hull('base', slab(hw, 0.7, 2 * hd - 0.1, hw / 2, -0.75, 0), 0.04, { a: 0.4, v: 0.9 });
        kit.hull('dark', slab(hw - 0.5, 0.06, 2 * hd - 0.7, hw / 2 + 0.05, -0.05, 0), 0.01, {
          a: 9,
        });
        // Ribs on the top face, and the latch blocks on the seam.
        for (const z of [-2.8, 0, 2.8]) {
          kit.hull('steel', slab(hw - 0.6, 0.1, 0.24, hw / 2, -0.04, z), 0.02, { a: 9 });
        }
        for (const z of [-3, 0, 3]) {
          kit.hull('steel', slab(0.5, 0.22, 0.7, 0.35, -0.04, z), 0.03, { a: 9 });
        }
      },
      [mirror, 1, 1],
    );
  });
}

/** The cold light along a leaf's edge at the seam. It is drawn as glow, and the skin gives it its own colour. */
export function seamLight(): Baked {
  return draw(13, (kit) => {
    const { halfDepth: hd } = HATCH;
    kit.hull('glow', slab(0.14, 0.04, 2 * hd - 0.9, 0, 0, 0), 0.008, { a: 9 });
  });
}

/**
 * A gantry tower at the side of the bay, standing on +x when `side` is 1: two posts, braces,
 * a ladder, a number plate and a panel that may hang open. `open` says which of its three
 * panels does; that one is drawn separately, by `panelDoor`.
 */
export function tower(side: 1 | -1, number: number): Baked {
  const x = side * 9.6;
  return draw(14, (kit) => {
    const height = 19;
    for (const z of [-1.6, 1.6]) {
      kit.hull('base', slab(0.9, height, 0.9, x, -0.2, z), 0.06, { a: 0.6, v: 0.9 });
    }
    // Cross braces between the posts, in a zig-zag, and a rung for each.
    for (let i = 0; i < 9; i++) {
      const y = 0.8 + i * 2;
      const [from, to]: [Point, Point] =
        i % 2 === 0
          ? [
              [x, y, -1.6],
              [x, y + 2, 1.6],
            ]
          : [
              [x, y, 1.6],
              [x, y + 2, -1.6],
            ];
      kit.along(from, to, (length) => kit.cyl('dark', [0, 0, 0], [0, length, 0], 0.09));
      kit.hull('dark', slab(0.9, 0.16, 3.4, x, y, 0), 0.02, { a: 9 });
    }
    // A cage ladder on the face toward the bay.
    for (let i = 0; i < 20; i++) {
      kit.cyl(
        'steel',
        [x - side * 0.55, 0.5 + i * 0.9, -0.5],
        [x - side * 0.55, 0.5 + i * 0.9, 0.5],
        0.05,
        0.05,
        8,
      );
    }
    kit.cyl('steel', [x - side * 0.55, 0.4, -0.5], [x - side * 0.55, 18, -0.5], 0.06, 0.06, 8);
    kit.cyl('steel', [x - side * 0.55, 0.4, 0.5], [x - side * 0.55, 18, 0.5], 0.06, 0.06, 8);
    // The carriage the clamp swings from, with the number on its face.
    const plates = kit.hull('plate', slab(1.5, 2.2, 3.8, x - side * 0.3, 10, 0), 0.05, {
      a: 9,
      plain: true,
    });
    kit.decal(plates, [-side, 0, 0], `G|${String(number).padStart(2, '0')}`, 1.9, 1.3, {
      dark: true,
    });
    // A pump and its hoses, low on the tower, and a cabinet higher up.
    kit.cyl('dark', [x - side * 0.8, 0.2, 2.8], [x - side * 0.8, 2.4, 2.8], 0.7, 0.7, 20);
    kit.hull('base', slab(1.1, 1.6, 1.6, x - side * 0.9, 10.2, -2.6), 0.04, { a: 0.3 });
    kit.at([x - side * 0.9, 11, -1.75], 0, () => kit.vent(0.8, 1.0, 5));
  });
}

/** A hinged panel on a tower, which may hang open. It is drawn with its hinge, a vertical edge, at the origin, the panel running along +z. */
export function panelDoor(): Baked {
  return draw(15, (kit) => {
    kit.hull('base', slab(0.07, 1.7, 1.4, 0.035, 0, 0.7), 0.015, { a: 0.2, v: 0.95 });
    kit.hull('steel', slab(0.14, 0.3, 0.2, 0.07, 0.7, 1.2), 0.02, { a: 9 });
  });
}

/** The sleeve of a clamp's arm, drawn at its pivot along +x, and the pad at its end. The rod between them is a plain cylinder. */
export function clampSleeve(): Baked {
  return draw(16, (kit) => {
    kit.cyl('dark', [0, 0, 0], [2.4, 0, 0], 0.62, 0.62, 18);
    kit.cyl('steel', [2.4, 0, 0], [2.7, 0, 0], 0.7, 0.7, 18);
    kit.joint([0, -0.9, 0], [0, 0.9, 0], 0.7);
    kit.hull('base', slab(0.9, 0.5, 1.4, 1.1, 0.55, 0), 0.04, { a: 9 });
  });
}

/** A clamp's pad, drawn with the point it grips at the origin, its body behind it and its jaws reaching on toward +x. */
export function clampPad(): Baked {
  return draw(17, (kit) => {
    kit.hull('base', slab(1.1, 1.9, 2.2, -0.55, -0.95, 0), 0.06, { a: 0.4, v: 0.9 });
    for (const z of [-1, 1]) {
      kit.hull('steel', slab(1.3, 0.34, 0.5, 0.35, -0.9, z * 1.25), 0.04, { a: 9 });
    }
    kit.hull('dark', slab(0.4, 1.6, 1.8, 0.1, -0.8, 0), 0.03, { a: 9 });
  });
}

/** A cap of the rod's cylinder: a plain tube, drawn along +x, one unit long, for scaling. */
export function rod(): Baked {
  return draw(18, (kit) => {
    kit.cyl('steel', [0, 0, 0], [1, 0, 0], 0.3, 0.3, 14);
  });
}

/** A lamp in a cage on a short arm, hanging from its own origin: the housing, and the lens drawn as glow. */
export function lamp(): { readonly body: Baked; readonly lens: Baked } {
  return {
    body: draw(19, (kit) => {
      kit.cyl('dark', [0, 0, 0], [0, 0.5, 0], 0.5, 0.35, 18);
      kit.cyl('steel', [0, 0, 0], [0, -0.06, 0], 0.62, 0.62, 18);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        kit.cyl(
          'steel',
          [Math.cos(a) * 0.58, -0.04, Math.sin(a) * 0.58],
          [Math.cos(a) * 0.4, -0.7, Math.sin(a) * 0.4],
          0.03,
          0.03,
          6,
        );
      }
      kit.cyl('steel', [0, -0.7, 0], [0, -0.74, 0], 0.46, 0.46, 18);
    }),
    lens: draw(20, (kit) => {
      kit.lathe(
        'glow',
        [
          [0.01, -0.62],
          [0.3, -0.5],
          [0.36, -0.22],
          [0.3, -0.06],
        ],
        18,
      );
    }),
  };
}

/** A hoist: the beam across the top of the bay, a trolley on it and the block the chain hangs from. Its chain is `chain`. */
export function hoist(): Baked {
  return draw(21, (kit) => {
    kit.hull('base', slab(21, 1.1, 1.6, 0, 0, 0), 0.06, { a: 0.5, v: 0.85 });
    kit.hull('dark', slab(21.4, 0.5, 2.1, 0, 0.4, 0), 0.04, { a: 9 });
    kit.hull('base', slab(2.4, 1.3, 2.2, 0, -1.3, 0), 0.06, { a: 0.4 });
    kit.cyl('steel', [0, -1.3, 0], [0, -1.7, 0], 0.5, 0.35, 16);
    kit.vent(1.4, 0.8, 4);
  });
}

/** A chain of `length` that hangs from its origin down -y: a ribbed hose of the same width, with a hook block at the end. */
export function chain(length: number): Baked {
  return draw(22, (kit) => {
    kit.tube(
      'dark',
      [
        [0, 0, 0],
        [0, -length * 0.5, 0],
        [0, -length + 0.5, 0],
      ],
      0.2,
      0.07,
    );
    kit.hull('steel', slab(0.8, 0.9, 0.7, 0, -length - 0.1, 0), 0.05, { a: 9 });
    kit.cyl('steel', [-0.14, -length - 0.05, 0.4], [0.14, -length - 0.05, 0.4], 0.14, 0.14, 8);
  });
}

/** A lug that stands on the mech's head, which the hook takes. */
export function lug(): Baked {
  return draw(23, (kit) => {
    kit.hull('plate', slab(0.9, 0.35, 0.9, 0, 0, 0), 0.04, { a: 9 });
    kit.cyl('steel', [0, 0.3, -0.18], [0, 0.3, 0.18], 0.24, 0.24, 14);
  });
}

/** The far wall of the bay: ribs, a long window band and a lintel, to give the dark something to hold. */
export function wall(): Baked {
  return draw(24, (kit) => {
    for (let i = -4; i <= 4; i++) {
      kit.hull('base', slab(1.1, 24, 1.4, i * 4.4, 0, 0), 0.06, { a: 0.8, v: 0.55 });
    }
    kit.hull('dark', slab(40, 1.6, 1.8, 0, 7.6, 0.2), 0.05, { a: 9 });
    kit.hull('dark', slab(40, 1.6, 1.8, 0, 17, 0.2), 0.05, { a: 9 });
    for (let i = -3; i <= 3; i++) {
      kit.at([i * 5.2, 12.3, 0.95], 0, () => kit.vent(1.4, 2.6, 6));
    }
  });
}

/** A second cradle, empty: a spreader bar with two pads on short chains, hanging from its origin. */
export function emptyCradle(): Baked {
  return draw(25, (kit) => {
    kit.hull('base', slab(5.6, 0.5, 0.8, 0, -0.5, 0), 0.04, { a: 0.4 });
    for (const x of [-2.6, 2.6]) {
      kit.tube(
        'dark',
        [
          [x, -0.5, 0],
          [x * 1.05, -1.6, 0],
          [x * 1.1, -2.5, 0],
        ],
        0.14,
        0.07,
      );
      kit.hull('base', slab(1.1, 1.9, 2.2, x * 1.1, -4.4, 0), 0.06, { a: 0.4, v: 0.9 });
    }
    kit.cyl('dark', [0, 0, 0], [0, -0.5, 0], 0.22, 0.22, 10);
  });
}
