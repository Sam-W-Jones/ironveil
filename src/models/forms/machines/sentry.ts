import type { Kit } from '../../kit';
import type { MachineLeg, MachineLegs, MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';
import { circle, polar, TAU } from './round';

/**
 * The Sentry: a turret on a tripod. Its head has three guns and no front,
 * and turns; its legs make the same three-pointed star below, standing still.
 */
const body: PartForm = (k, sub) => {
  // The hub the legs hang from.
  k.hull('dark', [...circle(6, 0.95, -0.42), ...circle(6, 1.05, 0.12)], 0.05, { a: 0 });
  k.hull('base', [...circle(6, 1.3, 0.05), ...circle(6, 1.36, 0.22), ...circle(6, 0.95, 0.52)], 0.05, { b: false });
  for (const { hip } of legs.legs) {
    const angle = Math.atan2(hip[0], hip[2]);
    k.at([0, 0, 0], [0, angle, 0], () =>
      k.both(() => k.hull('light', B(0.22, 0.7, 0.75, { x: 0.42, y: -0.42, z: 0.95, td: 0.7 }), 0.04, { a: 0.1 })),
    );
  }
  k.cyl('steel', [0, 0.45, 0], [0, 0.8, 0], 0.72, 0.72, 24);
  // Its shells hang under it in a drum, fed up through two hoses.
  k.cyl('dark', [0, -1.55, 0], [0, -0.4, 0], 0.56, 0.62, 18);
  k.lathe('light', [[0.62, -1.3], [0.7, -1.24], [0.7, -0.9], [0.64, -0.84]], 18);
  k.cyl('steel', [0, -1.75, 0], [0, -1.5, 0], 0.26, 0.4, 12);
  k.both(() => k.tube('dark', [[0.5, -1.0, 0.3], [0.95, -0.9, 0.5], [0.9, -0.2, 0.55], [0.6, 0.2, 0.4]], 0.09, 0.12));
  sub('spin', [0, 0.86, 0], head);
};

const head = (k: Kit): void => {
  k.cyl('dark', [0, -0.1, 0], [0, 0.14, 0], 0.9, 0.9, 24);
  // Six-sided, with a broad side behind each gun.
  const side = (r: number, y: number, spread: number) =>
    [0, 1, 2].flatMap((i) => [-spread, spread].map((s) => polar(r, (i / 3) * TAU + s, y)));
  k.hull('base', [...side(1.2, 0.08, 0.5), ...side(1.34, 0.4, 0.46), ...side(1.05, 1.0, 0.5)], 0.06, { b: false });
  k.hull('plate', [...side(0.92, 0.96, 0.5), ...side(0.66, 1.2, 0.5)], 0.04, { b: false });
  k.lathe('dark', [[0.46, 1.16], [0.46, 1.32], [0.3, 1.44], [0, 1.48]], 18);
  k.lathe('glow', [[0.5, 1.2], [0.54, 1.25], [0.48, 1.3]], 24);
  for (let i = 0; i < 3; i++) {
    k.at([0, 0.52, 0], [0, (i / 3) * TAU, 0], () => gun(k));
    // A fin and a grille between each two guns.
    k.at([0, 0, 0], [0, ((i + 0.5) / 3) * TAU, 0], () => {
      k.at([0, 0.5, 1.03], 0, () => k.vent(0.8, 0.4, 4));
      k.hull('accent', S([[0.07, 0.78, 0.7], [0.07, 0.82, 1.1], [0.05, 1.7, 1.0], [0.05, 1.62, 1.3], [0.07, 0.6, 1.2]]), 0.02, { a: 0 });
    });
  }
};

/** One gun, along +z from the head's middle. */
function gun(k: Kit): void {
  k.hull('dark', S([[0.3, -0.26, 0.9], [0.3, 0.26, 0.9], [0.24, -0.24, 1.75], [0.24, 0.2, 1.75]]), 0.04, { a: 0 });
  k.both(() =>
    k.hull(
      'light',
      [
        [0.28, -0.34, 1.0], [0.44, -0.24, 1.05], [0.28, 0.36, 1.0], [0.42, 0.28, 1.05], [0.27, -0.22, 1.72],
        [0.36, -0.16, 1.66], [0.27, 0.24, 1.72], [0.36, 0.2, 1.66],
      ],
      0.03,
      { a: 0.08 },
    ),
  );
  k.cyl('steel', [0, 0, 1.6], [0, 0, 2.5], 0.15, 0.13, 14);
  k.cyl('dark', [0, 0, 2.3], [0, 0, 2.72], 0.23, 0.23, 8, { flat: true });
  k.hull('eye', S([[0.2, 0.34, 1.12], [0.2, 0.44, 1.04], [0.17, 0.3, 1.24], [0.17, 0.36, 1.24]]), 0.01, { a: 0 });
  k.muzzle([0, 0, 2.76], [0, 0, 1], 0.9);
}

const thigh = (k: Kit, length: number): void => {
  k.joint([-0.36, 0, 0], [0.36, 0, 0], 0.32);
  k.hull('dark', B(0.32, length, 0.34, { y: -length }), 0.04, { a: 0 });
  k.hull(
    'base',
    S([
      [0.24, -0.2, 0.36], [0.3, -0.8, 0.44], [0.24, -length + 0.2, 0.36], [0.24, -0.2, -0.1], [0.3, -0.8, -0.16],
      [0.24, -length + 0.2, -0.1],
    ]),
    0.05,
    { b: false },
  );
  k.piston([0, -0.3, -0.4], [0, -length + 0.1, -0.34], 0.08);
};

const shin = (k: Kit, length: number): void => {
  k.joint([-0.34, 0, 0], [0.34, 0, 0], 0.32);
  k.hull('dark', B(0.2, length, 0.22, { y: -length }), 0.03, { a: 0 });
  // A blade that narrows to the ankle.
  k.hull(
    'base',
    S([
      [0.24, 0.3, 0.3], [0.32, -0.3, 0.5], [0.14, -length + 0.5, 0.24], [0.2, 0.1, -0.24], [0.26, -0.6, -0.3],
      [0.12, -length + 0.6, -0.14],
    ]),
    0.05,
    { b: false },
  );
  k.hull('accent', S([[0.12, -0.2, 0.52], [0.14, -0.7, 0.52], [0.07, -1.5, 0.42], [0.1, -0.7, 0.3]]), 0.02, { a: 0 });
};

const foot = (k: Kit, height: number): void => {
  k.joint([-0.24, 0, 0], [0.24, 0, 0], 0.2);
  k.hull('base', S([[0.2, 0.1, 0.2], [0.34, -height + 0.14, 0.7], [0.22, -height, 1.0], [0.52, -height, 0.1], [0.4, -height, -0.5], [0.18, 0.06, -0.24], [0.44, -height + 0.14, 0.0]]), 0.04, { a: 0.12 });
};

/** The leg at `angle` from ahead. */
const legAt = (angle: number, set: number): MachineLeg => {
  const [x, , z] = polar(2.75, angle, 0);
  return { hip: polar(1.15, angle, -0.08), stand: { x, z, set }, toe: angle };
};

const legs: MachineLegs = {
  seed: 5500,
  bones: { thigh: 1.55, shin: 3.05, knee: 1 },
  ankle: 0.42,
  // It never walks. It only shuffles its feet round when its body turns a long way.
  stepping: { slack: 1.4, time: 0.12, height: 0.7 },
  legs: [legAt(TAU / 6, 0), legAt(-TAU / 6, 1), legAt(Math.PI, 2)],
  thigh,
  shin,
  foot,
};

export const sentry: MachineModel = {
  body: { seeds: { main: 5401, sub: 5451, recoil: 5481 }, form: body },
  height: 3.5,
  legs,
};
