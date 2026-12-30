import type { ArmPose, MachineArm } from '../../arms';
import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';
import { arc, circle, polar, TAU } from './round';
import { turnstileArm } from './turnstileArm';
import { PLATE_AT, turnstilePlate } from './turnstilePlate';

/**
 * The Turnstile, the second sector's second boss: a battery on a ring let
 * into the floor. The ring never turns. The drum on it does, all at once: a
 * pale plate over its front half, a lit grille behind, and four arms of
 * barrels on a rail round its deck, straight out where its streams come from.
 * The plate falls off in its last phase. Its arms are in turnstileArm.ts and
 * the plate in turnstilePlate.ts.
 */

const HALF = Math.PI / 2;

/** How high the drum stands on its race, and the barrels on the drum: together, at the bullets' height. */
const RACE = 1.1;
const GUNS = 5.15;
/** How far out from the middle an arm is hinged, and how far up one is tipped that is not in use. */
const HINGE = 3.55;
const STOWED = 1.32;

/**
 * How each arm stands in each phase: where it points, in degrees from ahead
 * toward its left, or that it is folded up there. The streams in patterns.json
 * leave the same ways: two over 180 degrees, three over 240 and four over 270.
 * If those change, change these.
 */
const ARMS = [
  [{ out: 90 }, { out: 120 }, { out: 135 }],
  [{ out: -90 }, { out: -120 }, { out: -135 }],
  [{ up: 45 }, { out: 0 }, { out: 45 }],
  [{ up: -45 }, { up: -45 }, { out: -45 }],
] as const;

const body: PartForm = (k, sub) => {
  ring(k);
  sub('spin', [0, RACE, 0], drum);
  sub('shield', PLATE_AT, turnstilePlate, undefined, 'spin');
  sub('dish', [0, 7.55, -0.2], optic, undefined, 'spin');
};

/** What stands still: a flange bolted to the floor, marked all round, and the race the drum runs on. */
function ring(k: Kit): void {
  k.lathe('dark', [[8.05, 0], [8.0, 0.2], [7.3, 0.34], [6.3, 0.4], [6.3, 0.9], [5.5, 0.9], [5.4, 0.5], [0, 0.5]], 48);
  for (let i = 0; i < 24; i++) {
    const at = ((i + 0.5) / 24) * TAU;
    // Pale and dark by turns, so that it shows how the drum goes round over it.
    arc(k, i % 2 ? 'accent' : 'base', { from: 6.62, to: 7.86, low: 0.12, high: 0.56, at, half: 0.12, bevel: 0.14 }, 0.03, { a: 0 });
  }
  k.lathe('steel', [[6.12, 0.86], [6.2, 0.96], [6.2, 1.12], [5.7, 1.12], [5.6, 0.96]], 48);
  for (let i = 0; i < 32; i++) {
    k.at([0, 0, 0], [0, (i / 32) * TAU, 0], () => k.hull('steel', B(0.3, 0.34, 0.34, { y: 0.62, z: 6.36 }), 0.03, { a: 0, v: 0.8 }));
  }
  // Four clamps hold it down. Each is numbered with the way it lies.
  (['000', '090', '180', '270'] as const).forEach((degrees, i) => {
    k.at([0, 0, 0], [0, i * HALF + HALF / 2, 0], () => {
      const clamp = k.hull(
        'light',
        S([[0.7, 0, 8.75], [0.95, 0, 7.0], [0.62, 0.62, 8.35], [0.8, 0.95, 7.1], [0.6, 0.95, 6.9], [0.95, 0.5, 6.9]]),
        0.07,
        { b: false, plain: true },
      );
      k.decal(clamp, [0, 1, 0.4], degrees, 0.9, 0.45, { up: [0, 1, -1] });
      k.both(() => k.cyl('steel', [1.12, 0, 7.7], [1.12, 0.62, 7.7], 0.2, 0.2, 6, { flat: true }));
    });
  });
  // What feeds it runs off under the floor, all on one side.
  for (const angle of [2.62, 2.95, 3.5]) {
    k.at([0, 0, 0], [0, angle, 0], () => {
      k.hull('light', S([[0.36, 0, 7.8], [0.36, 0, 9.0], [0.24, 0.46, 7.7], [0.22, 0.3, 8.8]]), 0.04, { a: 0 });
      k.tube('dark', [[0, 0.3, 8.2], [0, 0.72, 7.4], [0, 1.0, 6.6]], 0.17, 0.2);
    });
  }
}

/** The drum: solid in front, where the plate is, and open behind. */
const drum = (k: Kit): void => {
  k.hull('dark', [...circle(12, 5.0, 0, 0.26), ...circle(12, 5.25, 0.5, 0.26), ...circle(12, 5.1, 1.15, 0.26)], 0.06, { a: 0 });
  k.hull('dark', [...circle(12, 4.1, 1.1, 0.26), ...circle(12, 4.1, 4.2, 0.26)], 0.05, { a: 0 });
  // Twelve sides of armour, but for the three at the back.
  for (let i = 0; i < 12; i++) {
    const at = (i / 12) * TAU;
    if (i >= 5 && i <= 7) continue;
    arc(k, i % 3 === 0 ? 'light' : 'base', { from: 4.0, to: 4.95, low: 1.3, high: 3.9, at, half: 0.235, bevel: 0.16 }, 0.06, { b: false });
  }
  k.hull('base', [...circle(12, 4.75, 3.95, 0.26), ...circle(12, 4.6, 4.3, 0.26), ...circle(12, 3.9, 4.55, 0.26)], 0.06, { b: false });
  k.lathe('accent', [[4.2, 4.5], [4.2, 4.62], [3.9, 4.62], [3.9, 4.5]], 24);
  rail(k);
  turret(k);
  grille(k);
};

/** The rail the arms ride on, with a tooth to every step round it. */
function rail(k: Kit): void {
  k.lathe('dark', [[4.42, 4.4], [4.4, 4.66], [2.75, 4.66], [2.7, 4.4]], 36);
  k.lathe('steel', [[4.3, 4.64], [4.28, 4.8], [4.02, 4.8], [4.0, 4.64]], 48);
  k.lathe('steel', [[3.1, 4.64], [3.08, 4.8], [2.86, 4.8], [2.84, 4.64]], 40);
  for (let i = 0; i < 36; i++) {
    k.at([0, 0, 0], [0, (i / 36) * TAU, 0], () => k.hull('base', B(0.34, 0.2, 0.5, { y: 4.62, z: 3.56 }), 0.03, { a: 0, v: 0.8 }));
  }
}

/** The housing in the middle, which feeds every arm. Its one eye looks ahead. */
function turret(k: Kit): void {
  k.hull('base', [...circle(8, 2.35, 4.4, HALF / 4), ...circle(8, 2.45, 5.4, HALF / 4), ...circle(8, 1.85, 6.6, HALF / 4)], 0.09, { b: false });
  const lid = k.hull('plate', [...circle(8, 1.62, 6.58, HALF / 4), ...circle(8, 1.35, 6.95, HALF / 4)], 0.05, { b: false, plain: true });
  k.decal(lid, [0, 1, 0], '08', 1.3, 0.65, { up: [0, 0, -1], dark: true, y: -0.75 });
  k.lathe('steel', [[1.0, 6.9], [1.0, 7.3], [0.86, 7.4], [0, 7.42]], 20);
  k.hull('eye', S([[0.7, 5.72, 2.2], [0.7, 6.0, 2.08], [0.08, 5.72, 2.24], [0.08, 6.0, 2.12], [0.6, 5.8, 1.9]]), 0.015, { a: 0 });
  k.hull('light', S([[0.95, 6.04, 2.3], [0.9, 6.2, 1.9], [0.8, 6.1, 2.45], [0.9, 6.32, 1.95]]), 0.03, { a: 0 });
}

/** Its back, which nothing covers: hot slats round the generator, and drums of shells on both sides. */
function grille(k: Kit): void {
  for (let i = -1; i <= 1; i++) {
    k.at([0, 0, 0], [0, Math.PI + i * 0.5, 0], () => {
      k.hull('eye', B(1.5, 1.4, 0.08, { y: 1.45, z: 4.16 }), 0.01, { a: 0 });
      // Tipped along the camera's sight, or the light between them is thinner than a pixel, and flickers as the drum turns.
      for (let row = 0; row < 4; row++) {
        k.at([0, 1.55 + row * 0.66, 4.42], [-0.98, 0, 0], () => k.hull('steel', B(1.86, 0.26, 0.5, { y: -0.13 }), 0.03, { a: 0, v: 0.7 }));
      }
    });
  }
  for (const side of [-1, 1]) {
    k.at([0, 0, 0], [0, Math.PI + side * 0.25, 0], () => k.hull('base', B(0.3, 3.0, 0.7, { y: 1.15, z: 4.5 }), 0.05, { a: 0 }));
    k.at([0, 0, 0], [0, Math.PI + side * 0.77, 0], () => k.hull('base', B(0.34, 3.0, 0.9, { y: 1.15, z: 4.55 }), 0.05, { a: 0 }));
    const [x, , z] = polar(4.75, Math.PI + side * 1.06, 0);
    k.at([x, 0, z], 0, () => {
      k.cyl('dark', [0, 0.9, 0], [0, 3.4, 0], 0.72, 0.72, 16);
      for (const y of [1.3, 2.8]) k.cyl('steel', [0, y, 0], [0, y + 0.14, 0], 0.77, 0.77, 16);
      k.cyl('light', [0, 3.36, 0], [0, 3.6, 0], 0.5, 0.42, 8, { flat: true });
    });
  }
}

/** The sight on top, which pans from side to side. */
const optic = (k: Kit): void => {
  k.cyl('dark', [0, -0.2, 0], [0, 0.25, 0], 0.34, 0.28, 14);
  k.hull('light', S([[0.62, 0.2, 0.5], [0.62, 0.72, 0.44], [0.55, 0.2, -0.6], [0.5, 0.78, -0.5]]), 0.05, { b: false });
  for (const [x, r] of [[0.28, 0.2], [-0.28, 0.14]] as const) {
    k.cyl('dark', [x, 0.46, 0.4], [x, 0.46, 0.66], r + 0.05, r + 0.05, 12);
    k.cyl('eye', [x, 0.46, 0.65], [x, 0.46, 0.68], r, r, 12);
  }
  k.cyl('steel', [-0.42, 0.7, -0.3], [-0.42, 2.2, -0.45], 0.05, 0.025, 6);
};

/** An arm as one step of its row above says. */
function poseOf(step: { readonly out: number } | { readonly up: number }): ArmPose {
  const ready = 'out' in step;
  const yaw = ((ready ? step.out : step.up) * Math.PI) / 180;
  return { at: polar(HINGE, yaw, GUNS), yaw, tip: ready ? 0 : STOWED, ready };
}

export const turnstile: MachineModel = {
  body: { seeds: { main: 7301, sub: 7351, recoil: 7381 }, form: body, cell: 0.16 },
  height: 0,
  legs: null,
  fixed: true,
  lean: 0.35,
  shedsAt: 2,
  arms: ARMS.map((steps): MachineArm => ({ shape: turnstileArm, poses: steps.map(poseOf) })),
};
