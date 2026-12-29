import { describe, expect, it } from 'vitest';
import {
  FrameWatch,
  guessQuality,
  qualityFromQuery,
  QualityGuard,
  qualityOf,
  QUALITY_LEVELS,
  stepDown,
  type QualityLevel,
} from '../../src/stage/quality';

describe('the stage’s quality', () => {
  it('guesses from the graphics driver', () => {
    expect(
      guessQuality('ANGLE (Google, Vulkan 1.3 (SwiftShader Device), SwiftShader driver)'),
    ).toBe('low');
    expect(guessQuality('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)')).toBe('medium');
    expect(guessQuality('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)')).toBe('high');
    expect(guessQuality('Apple M2')).toBe('high');
  });

  it('reads ?quality= and ignores anything else', () => {
    for (const level of QUALITY_LEVELS) expect(qualityFromQuery(level)).toBe(level);
    expect(qualityFromQuery('ultra')).toBeNull();
    expect(qualityFromQuery(null)).toBeNull();
  });

  it('steps down to low and no further', () => {
    expect(stepDown('high')).toBe('medium');
    expect(stepDown('medium')).toBe('low');
    expect(stepDown('low')).toBeNull();
  });

  it('draws no shadows or glow at low', () => {
    expect(qualityOf('low')).toMatchObject({ shadowMap: 0, bloom: false, samples: 0 });
  });
});

describe('FrameWatch', () => {
  const run = (watch: FrameWatch, gap: number, ms: number): boolean => {
    let late = false;
    for (let t = 0; t < ms; t += gap) late = watch.late(gap) || late;
    return late;
  };

  it('stays quiet at 60 frames a second, and speaks up after three slow seconds', () => {
    expect(run(new FrameWatch(), 1000 / 60, 20_000)).toBe(false);
    expect(run(new FrameWatch(), 1000 / 30, 2_900)).toBe(false);
    expect(run(new FrameWatch(), 1000 / 30, 3_100)).toBe(true);
  });

  it('takes a long gap for a pause, not a slow frame', () => {
    const watch = new FrameWatch();
    run(watch, 1000 / 30, 2_000);
    expect(watch.late(4_000)).toBe(false);
    expect(run(watch, 1000 / 30, 2_000)).toBe(false);
  });
});

describe('QualityGuard', () => {
  /** Plays half a minute on a machine that draws each level at its own pace, and lists the changes. */
  const play = (gaps: Readonly<Record<QualityLevel, number>>): QualityLevel[] => {
    const guard = new QualityGuard();
    const seen: QualityLevel[] = ['high'];
    let level: QualityLevel = 'high';
    for (let t = 0; t < 30_000; t += gaps[level]) {
      const next = guard.next(level, gaps[level]);
      if (next) seen.push((level = next));
    }
    return seen;
  };

  it('leaves a machine that keeps up alone', () => {
    expect(play({ high: 16.7, medium: 16.7, low: 16.7 })).toEqual(['high']);
  });

  it('steps down as far as it helps', () => {
    expect(play({ high: 50, medium: 16.7, low: 16.7 })).toEqual(['high', 'medium']);
    expect(play({ high: 60, medium: 33, low: 16.7 })).toEqual(['high', 'medium', 'low']);
  });

  it('goes back up, once, when something else sets the pace', () => {
    expect(play({ high: 33.3, medium: 33.3, low: 33.3 })).toEqual(['high', 'medium', 'high']);
  });
});
