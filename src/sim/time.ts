/**
 * The simulation's fixed step (architecture rule 3). It advances 60 times a
 * second of game time, whatever the screen's frame rate, so tests and replays
 * give the same result every time. This is a rule, not a tuning value.
 */
export const STEPS_PER_SECOND = 60;

/** Length of one step in milliseconds. */
export const STEP_MS = 1000 / STEPS_PER_SECOND;

/** A time in ms as a number of steps. It need not be whole: 180 ms is 10.8 steps. */
export function stepsIn(ms: number): number {
  return (ms * STEPS_PER_SECOND) / 1000;
}
