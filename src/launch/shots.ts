import type { Tuning } from '../config/tuning';

/** Where the camera is and what it looks at, in model units. */
export interface Shot {
  readonly at: readonly [x: number, y: number, z: number];
  readonly to: readonly [x: number, y: number, z: number];
}

/** Which of the three shots it is: the mech hanging, the clamps, the hatch. */
export type ShotName = 'hang' | 'clamps' | 'hatch';

/** What the shots need to know of the mech as it hangs. */
export interface Hung {
  /** The height of its top and of its shoulders. */
  readonly top: number;
  readonly shoulder: number;
  /** How wide it is across the shoulders, and how far apart the clamps' pads sit. */
  readonly width: number;
}

/** Which shot it is at `ms` into the beats: the first until they begin, the second for the clamps, the third from the hatch on. */
export function shotAt(
  ms: number,
  time: Pick<Tuning['launch'], 'hatchAtMs' | 'cutEarlyMs'>,
): ShotName {
  if (ms < 0) return 'hang';
  return ms < time.hatchAtMs - time.cutEarlyMs ? 'clamps' : 'hatch';
}

/**
 * The shot, as it stands `seconds` into it, standing on `side` of the mech
 * (1 for its own left). The camera is low and hardly moves.
 */
export function shotOf(
  name: ShotName,
  side: 1 | -1,
  hung: Hung,
  seconds: number,
  drift: number,
): Shot {
  const { top, shoulder } = hung;
  const middle = (top + hung.shoulder - 3.4) / 2 + 0.6;
  if (name === 'hang') {
    // Wide, from low in front and a little to one side, creeping in.
    const back = 43 - drift * seconds;
    return { at: [side * 13, 7.2, back], to: [0, 9.4, 0] };
  }
  if (name === 'clamps') {
    // Close on the shoulder the first clamp holds, from the other side and above.
    return {
      at: [-side * 6.5 - drift * seconds * 0.5, shoulder + 1.6, 15.5],
      to: [side * 3.4, shoulder - 0.2, 0],
    };
  }
  // Low across the deck, so that the hatch's edge hides what falls below it.
  return { at: [-side * 19 + drift * seconds, 1.7, 24], to: [0, middle - 1.2, 0] };
}
