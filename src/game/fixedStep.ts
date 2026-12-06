/** The tuning values that shape how drawn frames turn into simulation steps. */
export interface ClockSettings {
  readonly maxStepsPerFrame: number;
  readonly snapMs: number;
}

/**
 * Turns the time between drawn frames into whole simulation steps
 * (architecture rule 3). Leftover time carries over to the next frame, and
 * alpha says how far the game is between the last step and the next, so
 * drawing can blend positions on screens faster than 60 Hz.
 */
export class FixedStepClock {
  private carried = 0;

  constructor(private readonly stepMs: number) {}

  /** Adds one frame's elapsed time and returns how many steps to run now. */
  advance(frameMs: number, settings: ClockSettings): number {
    let ms = Math.max(frameMs, 0);
    if (Math.abs(ms - this.stepMs) <= settings.snapMs) ms = this.stepMs;

    this.carried += ms;
    // The tiny allowance stops rounding error turning exactly one step's
    // worth of time into zero steps.
    const due = Math.floor(this.carried / this.stepMs + 1e-9);
    this.carried = Math.max(0, this.carried - due * this.stepMs);
    // Steps beyond the cap are dropped, not saved for later: the game slows
    // down for a moment instead of lurching forward.
    return Math.min(due, settings.maxStepsPerFrame);
  }

  /** How far from the last step to the next one, from 0 up to (not including) 1. */
  get alpha(): number {
    return Math.min(this.carried / this.stepMs, 1);
  }

  /** Forgets carried time, for example after the game was paused. */
  reset(): void {
    this.carried = 0;
  }
}
