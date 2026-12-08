import { describe, expect, it } from 'vitest';
import { FrameStats, summarise } from '../../src/game/frameStats';

/** One frame that starts at `frameTime` and takes `workMs` to update and draw. */
function frame(stats: FrameStats, frameTime: number, workMs: number): void {
  stats.begin(frameTime, frameTime);
  stats.end(frameTime + workMs);
}

describe('FrameStats', () => {
  it('reports zeros before any frame', () => {
    expect(new FrameStats(4).summary(99)).toEqual({
      samples: 0,
      workMean: 0,
      workP95: 0,
      gapMean: 0,
      gapP95: 0,
    });
  });

  it('uses the first frame only as the baseline for the next gap', () => {
    const stats = new FrameStats(4);
    frame(stats, 1000, 5);
    expect(stats.summary(99).samples).toBe(0);
  });

  it('records the work in each frame and the gap since the last one', () => {
    const stats = new FrameStats(4);
    frame(stats, 1000, 9);
    frame(stats, 1016, 2);
    frame(stats, 1034, 4);
    const summary = stats.summary(99);
    expect(summary.samples).toBe(2);
    expect(summary.workMean).toBe(3);
    expect(summary.gapMean).toBe(17);
    expect(summary.gapP95).toBe(18);
  });

  it('keeps only the most recent frames once full', () => {
    const stats = new FrameStats(3);
    frame(stats, 0, 100);
    frame(stats, 10, 100);
    frame(stats, 20, 100);
    frame(stats, 30, 1);
    frame(stats, 40, 2);
    frame(stats, 50, 3);
    const summary = stats.summary(99);
    expect(summary.samples).toBe(3);
    expect(summary.workMean).toBe(2);
    expect(summary.workP95).toBe(3);
  });

  it('takes the 95th percentile as the value 95% of frames are at or below', () => {
    const stats = new FrameStats(20);
    frame(stats, 0, 0);
    for (let i = 1; i <= 20; i += 1) frame(stats, i * 10, i);
    expect(stats.summary(99).workP95).toBe(19);
  });

  it('sorts numbers by size, not as text', () => {
    const stats = new FrameStats(3);
    frame(stats, 0, 0);
    frame(stats, 10, 100);
    frame(stats, 20, 9);
    frame(stats, 30, 10);
    expect(stats.summary(99).workP95).toBe(100);
  });

  it('does not count the time the page was hidden as a frame gap', () => {
    const stats = new FrameStats(4);
    frame(stats, 0, 1);
    frame(stats, 16, 1);
    stats.forgetLastFrame();
    frame(stats, 30_000, 1);
    frame(stats, 30_016, 1);
    const summary = stats.summary(99);
    expect(summary.samples).toBe(2);
    expect(summary.gapMean).toBe(16);
  });

  it('gives the last frames timed, oldest first, and how many it has timed in all', () => {
    const stats = new FrameStats(3);
    frame(stats, 0, 0);
    for (let i = 1; i <= 5; i += 1) frame(stats, i * 10 + i, i);
    expect(stats.recent(2)).toEqual({ total: 5, work: [4, 5], gap: [11, 11] });
    // Asking for more than it keeps gives what it keeps.
    expect(stats.recent(10)).toEqual({ total: 5, work: [3, 4, 5], gap: [11, 11, 11] });
    expect(stats.recent(0)).toEqual({ total: 5, work: [], gap: [] });
  });

  it('counts only frames it timed, not the baselines', () => {
    const stats = new FrameStats(4);
    frame(stats, 0, 1);
    frame(stats, 16, 1);
    stats.forgetLastFrame();
    frame(stats, 900, 1);
    expect(stats.recent(4).total).toBe(1);
  });

  it('sums up only the frames asked for', () => {
    const stats = new FrameStats(8);
    frame(stats, 0, 0);
    frame(stats, 10, 50);
    frame(stats, 30, 2);
    frame(stats, 40, 4);
    expect(stats.summary(2)).toEqual({
      samples: 2,
      workMean: 3,
      workP95: 4,
      gapMean: 15,
      gapP95: 20,
    });
  });

  it('sums up any run of frames the same way', () => {
    expect(summarise({ work: [1, 3], gap: [16, 18] })).toEqual({
      samples: 2,
      workMean: 2,
      workP95: 3,
      gapMean: 17,
      gapP95: 18,
    });
  });

  it('ignores an end with no begin before it', () => {
    const stats = new FrameStats(4);
    frame(stats, 0, 1);
    frame(stats, 16, 1);
    stats.end(500);
    expect(stats.summary(99).samples).toBe(1);
  });
});
