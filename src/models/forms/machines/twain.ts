import type { ArmPose, MachineArm } from '../../arms';
import type { Kit } from '../../kit';
import type { MachineModel } from '../../machine';
import type { PartForm } from '../../part';
import { B, S } from '../../shapes';
import { twainBar, twainHoop } from './twainCrests';
import { twainLegs } from './twainLegs';
import { twainBlade, twainGun } from './twainArms';

/**
 * The Twain, the third sector's second boss: two tall, thin machines, each
 * with a gun on one shoulder and a blade on the other, and one of the two in
 * use. They take turns at each, so what tells them apart says nothing of what
 * they do: one wears a hoop over its shoulders and the other a bar across
 * them, both pale, with a line of light along the top for where it is dark.
 * They are each other's mirror too. Crests are in twainCrests.ts, arms in
 * twainArms.ts and legs in twainLegs.ts.
 */
const body =
  (crest: (k: Kit) => void, number: string): PartForm =>
  (k) => {
    waist(k);
    chest(k, number);
    head(k);
    pack(k);
    crest(k);
  };

/** The hips and a waist that is hardly there. */
function waist(k: Kit): void {
  k.hull('dark', B(1.5, 0.8, 0.9, { y: -1.25, tw: 0.75 }), 0.06, { a: 0 });
  k.hull('base', S([[0.42, -1.5, 0.5], [0.5, -0.7, 0.62], [0.3, -0.45, 0.5], [0.42, -1.5, 0.3], [0.5, -0.6, 0.3]]), 0.04, { a: 0 });
  k.cyl('steel', [0, -0.5, 0], [0, -0.3, 0], 0.46, 0.46, 18);
  k.cyl('dark', [0, -0.4, 0], [0, 1.0, 0], 0.3, 0.34, 14);
  k.both(() => {
    k.piston([0.44, -0.4, 0.18], [0.56, 0.95, 0.24], 0.08);
    k.tube('dark', [[0.3, -0.3, -0.35], [0.5, 0.2, -0.5], [0.42, 0.9, -0.45]], 0.09, 0.12);
    // Plates that hang over the hips, and leave the legs free.
    k.hull('base', [[0.72, -0.5, 0.5], [0.95, -0.55, 0.42], [0.72, -0.5, -0.5], [0.95, -0.55, -0.42], [1.0, -1.5, 0.34], [1.12, -1.45, 0.28], [1.0, -1.5, -0.34], [1.12, -1.45, -0.28]], 0.04, { b: false });
  });
}

/** A chest like a keel, deeper than it is wide. */
function chest(k: Kit, number: string): void {
  k.hull('dark', S([[0.5, 0.75, 0.55], [0.5, 0.75, -0.6], [0.95, 2.9, 0.5], [0.95, 2.9, -0.7], [0.6, 3.1, 0.3]]), 0.06, { a: 0 });
  k.both((side) => {
    const plate = k.hull(
      'plate',
      [
        [0.09, 0.9, 1.0], [0.52, 1.05, 0.72], [0.09, 2.2, 1.42], [0.98, 2.35, 0.86], [0.09, 3.0, 0.95], [0.88, 3.1, 0.55],
        [0.09, 1.0, 0.6], [0.5, 1.1, 0.4], [0.92, 2.4, 0.3],
      ],
      0.05,
      { b: false, plain: side > 0 },
    );
    if (side > 0) k.decal(plate, [0.4, 0.6, 1], number, 0.62, 0.31, { dark: true });
    // Flanks: a dark vent under the arm.
    k.hull('base', [[0.6, 1.0, 0.36], [0.62, 1.0, -0.6], [1.06, 2.5, 0.3], [1.06, 2.5, -0.62], [0.9, 2.95, 0.2], [0.9, 2.95, -0.6], [0.4, 1.4, 0], [0.5, 2.6, 0]], 0.05, { b: false });
    k.at([0.9, 1.85, -0.14], [0, Math.PI / 2, 0.3], () => k.vent(0.62, 0.6, 4));
    // The yoke that carries an arm.
    k.hull('light', [[0.6, 2.95, 0.4], [0.6, 2.95, -0.5], [1.5, 2.85, 0.26], [1.5, 2.85, -0.36], [0.6, 2.4, 0.3], [1.5, 2.35, 0.2], [0.6, 2.4, -0.4], [1.5, 2.35, -0.3]], 0.05, { b: false });
    k.joint([1.2, 2.5, 0], [1.66, 2.5, 0], 0.46);
    k.tube('dark', [[0.5, 2.9, -0.5], [0.95, 3.15, -0.6], [1.35, 2.9, -0.4]], 0.09, 0.12);
  });
  k.hull('steel', B(0.12, 1.5, 0.2, { y: 1.1, z: 1.02, sz: 0.34 }), 0.03, { a: 0 });
}

/** A tall thin head. Its one eye is a slit from brow to chin, on a slope that shows from above. */
function head(k: Kit): void {
  k.cyl('dark', [0, 3.0, 0.1], [0, 3.4, 0.14], 0.3, 0.26, 14);
  k.hull('base', S([[0.3, 3.3, 0.72], [0.4, 3.35, -0.2], [0.42, 3.9, 0.5], [0.4, 4.0, -0.35], [0.24, 4.62, -0.05], [0.24, 4.6, -0.5], [0.16, 3.3, 0.86]]), 0.05, { b: false });
  k.both(() => k.hull('plate', [[0.13, 3.4, 0.98], [0.32, 3.45, 0.74], [0.15, 4.62, 0.14], [0.3, 4.55, 0.0], [0.13, 3.5, 0.7], [0.15, 4.6, -0.3], [0.3, 4.5, -0.3]], 0.03, { b: false }));
  k.hull('eye', S([[0.085, 3.52, 0.94], [0.095, 4.5, 0.2], [0.06, 3.52, 0.7], [0.06, 4.45, 0.0]]), 0.012, { a: 0 });
}

/** What drives it: two thrusters with long vanes over them. They burn as it lunges. */
function pack(k: Kit): void {
  k.hull('base', S([[0.62, 1.2, -0.6], [0.7, 3.0, -0.65], [0.5, 1.3, -1.3], [0.55, 3.05, -1.25], [0.4, 3.3, -0.8]]), 0.06, { b: false });
  k.both(() => {
    k.at([0.5, 1.5, -1.25], [-Math.PI / 2 - 0.42, 0, 0], () => k.nozzle(0.34, 0.7, 3));
    // Vanes swept down and back, one behind the other.
    for (const [x, reach] of [[0.34, 1.0], [0.74, 0.72]] as const) {
      k.hull('light', [[x - 0.05, 3.1, -0.9], [x + 0.05, 3.1, -0.9], [x - 0.04, 3.3, -1.3], [x + 0.04, 3.3, -1.3], [x + 0.1, 2.1, -1.4 - reach], [x + 0.16, 2.1, -1.4 - reach], [x + 0.08, 1.6, -1.3 - reach], [x + 0.14, 1.6, -1.3 - reach], [x - 0.03, 2.0, -1.0], [x + 0.05, 2.0, -1.0]], 0.02, { a: 0.1, b: false });
    }
  });
  k.hull('glow', B(0.5, 0.1, 0.06, { y: 2.3, z: -1.32 }), 0.01, { a: 0 });
}

/** Where an arm is hung, `side` 1 for the left. */
const at = (side: 1 | -1): ArmPose['at'] => [side * 1.72, 2.5, 0];

/**
 * How each arm stands, for the stances in src/stage/stances.ts: blade, gun
 * and lunge. What is not in use lies back along its flank, out of the way.
 */
function arms(gunSide: 1 | -1): readonly MachineArm[] {
  const bladeSide = gunSide === 1 ? -1 : 1;
  const back = (side: 1 | -1): ArmPose => ({ at: at(side), yaw: side * 2.8, tip: 0.62 });
  return [
    {
      shape: twainGun,
      poses: [back(gunSide), { at: at(gunSide), yaw: 0, ready: true }, back(gunSide)],
    },
    {
      shape: twainBlade,
      poses: [
        // Held low and out, and then straight ahead.
        { at: at(bladeSide), yaw: bladeSide * 0.42, tip: 0.1, ready: true },
        back(bladeSide),
        { at: at(bladeSide), yaw: bladeSide * -0.14, tip: -0.12, ready: true },
      ],
    },
  ];
}

const twainSecond: MachineModel = {
  body: { seeds: { main: 7601, sub: 7651, recoil: 7681 }, form: body(twainBar, '2/2') },
  height: 5.8,
  legs: twainLegs,
  arms: arms(-1),
};

export const twain: MachineModel = {
  body: { seeds: { main: 7501, sub: 7551, recoil: 7581 }, form: body(twainHoop, '1/2') },
  height: 5.8,
  legs: twainLegs,
  arms: arms(1),
  second: twainSecond,
};
