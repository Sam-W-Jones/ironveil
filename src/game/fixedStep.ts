/** The tuning values that shape how drawn frames turn into simulation steps. */
export interface ClockSettings {
  readonly maxStepsPerFrame: number;
  readonly snapMs: number;
}

/**
 * Turns the time between drawn frames into whole simulation steps
 * (architecture rule 3). The simulation runs up to one step ahead of the
 * present, and alpha says where the present falls between the last two
 * steps, so drawing can blend them. At 60 Hz every frame runs one step and
 * draws it as it is; faster screens draw blends in between, which adds no
 * delay because the newest step is never behind the present.
 */
export class FixedStepClock {
  /** How far the simulation is ahead of the present, from 0 up to one step. */
  private ahead = 0;

  constructor(private readonly stepMs: number) {}

  /** Adds one frame's elapsed time and returns how many steps to run now. */
  advance(frameMs: number, settings: ClockSettings): number {
    let ms = Math.max(frameMs, 0);
    if (Math.abs(ms - this.stepMs) <= settings.snapMs) ms = this.stepMs;

    const behind = ms - this.ahead;
    // The tiny allowance stops rounding error turning exactly one step's
    // worth of time into two steps.
    const due = Math.max(0, Math.ceil(behind / this.stepMs - 1e-9));
    if (due > settings.maxStepsPerFrame) {
      // Steps beyond the cap are dropped, not saved for later: the game slows
      // down for a moment instead of lurching forward.
      this.ahead = 0;
      return settings.maxStepsPerFrame;
    }
    this.ahead = Math.max(0, due * this.stepMs - behind);
    return due;
  }

  /**
   * Where the present falls between the step before last (0) and the last
   * step (1). Drawing blends the two by this much.
   */
  get alpha(): number {
    return 1 - this.ahead / this.stepMs;
  }

  /** Forgets any time carried between frames, for example after a pause. */
  reset(): void {
    this.ahead = 0;
  }
}
