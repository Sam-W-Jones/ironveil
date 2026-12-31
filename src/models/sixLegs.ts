import { foot, hipFrame, shin, thigh } from './forms/sixLegs';
import { polar } from './forms/machines/round';
import type { MachineLeg, MachineModel } from './machine';

/**
 * Six legs for a mech that carries a great deal: three a side, wider and
 * lower than the four of quadLegs.ts and drawn in the same manner. The first
 * and last of one side step with the middle one of the other, so that three
 * are always down.
 */

/** The leg toward `angle` from ahead, its foot `out` from the middle. */
const legAt = (angle: number, out: number, set: number): MachineLeg => {
  const [x, , z] = polar(out, angle, 0);
  return { hip: polar(1.55, angle, -0.3), stand: { x, z, set }, toe: angle };
};

/** How far round each pair is, from ahead, and how far out it stands. */
const PAIRS = [
  { angle: 0.68, out: 3.55 },
  { angle: Math.PI / 2, out: 3.45 },
  { angle: Math.PI - 0.68, out: 3.55 },
] as const;

const legs = PAIRS.flatMap(({ angle, out }, i) => [
  legAt(angle, out, i % 2),
  legAt(-angle, out, (i + 1) % 2),
]);

/** The hips ride lower than a pair of legs carries them. */
const HEIGHT = 4.5;

export const SIX_LEGS: MachineModel = {
  body: {
    seeds: { main: 7150, sub: 7160, recoil: 7170 },
    form: (kit) => hipFrame(kit, legs),
  },
  height: HEIGHT,
  legs: {
    seed: 7100,
    bones: { thigh: 2.35, shin: 3.15, knee: 1 },
    ankle: 0.86,
    // Long slow steps for something this heavy, as far as its legs reach.
    stepping: { slack: 2, time: 0.17, height: 0.85 },
    legs,
    // The rear one on its right, which trails behind it.
    drags: 5,
    thigh,
    shin,
    foot,
  },
};
