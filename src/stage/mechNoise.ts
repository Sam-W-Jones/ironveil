/** What the legs of your mech can be heard doing now. */
export interface MechNoise {
  /** How hard its thrusters work, from 0 to about 1, and whether they push it through a dash. */
  readonly rush: number;
  readonly dashing: boolean;
  /** How fast its tracks run, from 0 to 1. */
  readonly tracks: number;
  /** How many strides its feet have taken so far, for legs that walk. */
  readonly steps: number;
  /** Whether those are six legs, which are the heaviest. */
  readonly heavy: boolean;
}

/** Nothing to hear. */
export const SILENCE: MechNoise = { rush: 0, dashing: false, tracks: 0, steps: 0, heavy: false };
