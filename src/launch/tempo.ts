import type { Cues } from './timeline';

/** A stretch in which the picture's own time runs slowly: everything that drifts, flickers or falls is held. */
interface Slow {
  readonly from: number;
  readonly to: number;
  /** How fast time runs in it: 1 as usual. */
  readonly speed: number;
}

/** The held moments: the breath before the shot, and the pose. */
const slowIn = ({ hush, fire, open, dive, beat }: Cues): readonly Slow[] => [
  { from: hush + beat * 0.45, to: fire, speed: 0.04 },
  { from: open + beat * 1.1, to: dive - beat * 0.4, speed: 0.16 },
];

/** The picture's own time at `ms`, in milliseconds: it runs beside the clock, but for the held moments. */
export const flowAt = (ms: number, cues: Cues): number =>
  slowIn(cues).reduce(
    (flow, { from, to, speed }) => flow - Math.max(0, Math.min(ms, to) - from) * (1 - speed),
    ms,
  );
