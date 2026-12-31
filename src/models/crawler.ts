import { belt, hull, pod, PITCH } from './forms/crawler';
import type { MachineModel } from './machine';

/** Where the four tracks stand: far enough apart to turn right round without meeting. */
const CORNERS = [
  { x: 2.05, z: 2 },
  { x: -2.05, z: 2 },
  { x: 2.05, z: -2 },
  { x: -2.05, z: -2 },
] as const;

/** Four short tracks under a mech, at the corners of a low hull that carries its waist. */
export const CRAWLER: MachineModel = {
  body: {
    seeds: { main: 7250, sub: 7260, recoil: 7270 },
    form: (kit) => hull(kit, CORNERS),
  },
  height: 4.7,
  legs: null,
  tracks: { seed: 7230, at: CORNERS, pitch: PITCH, pod, belt },
};
