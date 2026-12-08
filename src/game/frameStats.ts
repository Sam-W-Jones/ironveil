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

/** The times of recent frames, oldest first, in milliseconds. */
export interface FrameLog {
  /** Frames timed since the game started, including those no longer kept. */
  readonly total: number;
  /** The game's own work in each frame. */
  readonly work: readonly number[];
  /** The time from the frame before to each frame. */
  readonly gap: readonly number[];
}

/**
 * Keeps the last few frame times in fixed buffers, for the debug panel and
 * the stress tests. The caller passes in clock readings, so this stays free
 * of browser APIs and can be unit-tested.
 */
export class FrameStats {
  private readonly work: Float64Array;
  private readonly gap: Float64Array;
  private count = 0;
  private next = 0;
  private total = 0;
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
      this.total += 1;
    }
    this.startedAt = null;
  }

  /** The last `count` frames timed, or as many as it keeps if fewer. */
  recent(count: number): FrameLog {
    const kept = Math.max(0, Math.min(count, this.count));
    const work: number[] = [];
    const gap: number[] = [];
    const size = this.work.length;
    for (let i = kept; i > 0; i--) {
      const at = (this.next - i + size) % size;
      work.push(this.work[at]!);
      gap.push(this.gap[at]!);
    }
    return { total: this.total, work, gap };
  }

  /** The numbers for the last `count` frames, or as many as it keeps if fewer. */
  summary(count: number): FrameSummary {
    return summarise(this.recent(count));
  }
}

/** The numbers for a run of frames. */
export function summarise({ work, gap }: Pick<FrameLog, 'work' | 'gap'>): FrameSummary {
  return {
    samples: work.length,
    workMean: mean(work),
    workP95: percentile(work, 0.95),
    gapMean: mean(gap),
    gapP95: percentile(gap, 0.95),
  };
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

/** The value that the given share of samples are at or below. */
function percentile(values: readonly number[], share: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]!;
}
