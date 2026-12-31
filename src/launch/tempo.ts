import type { Cues } from './timeline';

/** A stretch in which the picture's own time runs slowly: everything that drifts, flickers or falls is held. */
interface Slow {
  readonly from: number;
  readonly to: number;
  /** How fast time runs in it: 1 as usual. */
  readonly speed: number;
}

/** The breath before the shot. */
const held = ({ hush, fire, beat }: Cues): Slow => ({
  from: hush + beat * 0.45,
  to: fire,
  speed: 0.04,
});

/** The picture's own time at `ms`, in milliseconds: it runs beside the clock, but for the held breath. */
export function flowAt(ms: number, cues: Cues): number {
  const { from, to, speed } = held(cues);
  return ms - Math.max(0, Math.min(ms, to) - from) * (1 - speed);
}
