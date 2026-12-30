import { foot, pelvis, shin, thigh } from './forms/quadLegs';
import { polar } from './forms/machines/round';
import type { Kit } from './kit';
import type { MachineLeg, MachineLegs, MachineModel } from './machine';

/**
 * Four legs for a mech, in place of its two: a hip frame that a core's waist
 * sits on, and one leg drawn once and stood at each corner. Only shapes and
 * measurements; whoever rigs them walks them with `Footfalls`.
 */
export interface QuadLegs extends MachineLegs {
  /** The hip frame, drawn about the pelvis's own joint. */
  readonly pelvis: (kit: Kit) => void;
  /** How high the pelvis rides over the ground, and how far above it the core stands: the Kestrel's own. */
  readonly height: number;
  readonly waist: number;
}

/** The leg toward `angle` from ahead. Those at opposite corners step together. */
const legAt = (angle: number, set: number): MachineLeg => {
  const [x, , z] = polar(3.5, angle, 0);
  return { hip: polar(1.45, angle, -0.22), stand: { x, z, set }, toe: angle };
};

const corners = [legAt(0.8, 0), legAt(-0.8, 1), legAt(Math.PI - 0.8, 1), legAt(0.8 - Math.PI, 0)];

export const quadLegs: QuadLegs = {
  seed: 7000,
  height: 5.45,
  waist: 0.74,
  pelvis: (kit) => pelvis(kit, corners),
  bones: { thigh: 2.4, shin: 3.5, knee: 1 },
  ankle: 0.78,
  stepping: { slack: 1.6, time: 0.13, height: 0.8 },
  legs: corners,
  thigh,
  shin,
  foot,
};

/** The same legs as something that can walk by itself, with their hip frame for a body. */
export const FOUR_LEGS: MachineModel = {
  body: { seeds: { main: 7050, sub: 7060, recoil: 7070 }, form: quadLegs.pelvis },
  height: quadLegs.height,
  legs: quadLegs,
};
