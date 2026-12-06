/** Recent frame times, in milliseconds. */
export interface FrameSummary {
  /** How many frames the numbers cover. */
  readonly samples: number;
  /** The game's own work per frame: updating and drawing, not the graphics card. */
  readonly workMean: number;
  readonly workP95: number;
  /** The time from one frame to the next, which is what you see as frame rate. */
  readonly gapMean: number;
  readonly gapP95: number;
}

/**
 * Keeps the last few frame times in fixed buffers, for the debug panel and
 * the stress test. The caller passes in clock readings, so this stays free of
 * browser APIs and can be unit-tested.
 */
export class FrameStats {
  private readonly work: Float64Array;
  private readonly gap: Float64Array;
  private count = 0;
  private next = 0;
  private startedAt: number | null = null;
  private lastFrameTime: number | null = null;
  private pendingGap: number | null = null;

  constructor(capacity: number) {
    this.work = new Float64Array(capacity);
    this.gap = new Float64Array(capacity);
  }

  /** Call as a frame starts, with that frame's timestamp and the clock now. */
  begin(frameTime: number, now: number): void {
    this.pendingGap = this.lastFrameTime === null ? null : frameTime - this.lastFrameTime;
    this.lastFrameTime = frameTime;
    this.startedAt = now;
  }

  /**
   * Forgets the last frame's time, so the next frame only sets a new baseline.
   * Call when the page comes back into view: no frames run while it is hidden,
   * and the time away is not a frame gap.
   */
  forgetLastFrame(): void {
    this.lastFrameTime = null;
    this.pendingGap = null;
    this.startedAt = null;
  }

  /** Call once the frame is drawn. The first frame only sets the baseline. */
  end(now: number): void {
    if (this.startedAt === null) return;
    if (this.pendingGap !== null) {
      this.work[this.next] = now - this.startedAt;
      this.gap[this.next] = this.pendingGap;
      this.next = (this.next + 1) % this.work.length;
      this.count = Math.min(this.count + 1, this.work.length);
    }
    this.startedAt = null;
  }

  summary(): FrameSummary {
    const work = this.work.slice(0, this.count);
    const gap = this.gap.slice(0, this.count);
    return {
      samples: this.count,
      workMean: mean(work),
      workP95: percentile(work, 0.95),
      gapMean: mean(gap),
      gapP95: percentile(gap, 0.95),
    };
  }
}

function mean(values: Float64Array): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

/** The value that the given share of samples are at or below. */
function percentile(values: Float64Array, share: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort();
  return sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]!;
}
