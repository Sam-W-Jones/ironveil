import { describe, expect, it } from 'vitest';
import { easeToward, leanTarget } from '../../src/game/cameraLean';
import { moveFromKeys } from '../../src/game/controls';

const keys = (...codes: string[]) => moveFromKeys(new Set(codes));

describe('moveFromKeys', () => {
  it('reads WASD and the arrow keys by position', () => {
    expect(keys()).toEqual({ x: 0, y: 0 });
    expect(keys('KeyW')).toEqual({ x: 0, y: -1 });
    expect(keys('KeyA')).toEqual({ x: -1, y: 0 });
    expect(keys('KeyS')).toEqual({ x: 0, y: 1 });
    expect(keys('KeyD')).toEqual({ x: 1, y: 0 });
    expect(keys('ArrowUp', 'ArrowRight')).toEqual({ x: 1, y: -1 });
  });

  it('cancels opposite keys, even across WASD and the arrows', () => {
    expect(keys('KeyA', 'KeyD')).toEqual({ x: 0, y: 0 });
    expect(keys('KeyW', 'ArrowDown', 'KeyD')).toEqual({ x: 1, y: 0 });
  });

  it('counts a direction once when both of its keys are held', () => {
    expect(keys('KeyD', 'ArrowRight')).toEqual({ x: 1, y: 0 });
  });

  it('ignores other keys', () => {
    expect(keys('Space', 'KeyQ', 'Backquote')).toEqual({ x: 0, y: 0 });
  });
});

const look = { lean: 0.25, leanMax: 80, leanSmoothMs: 100 };
const view = { width: 960, height: 540 };

describe('leanTarget', () => {
  it('does not lean without a pointer, or with it in the middle of the view', () => {
    expect(leanTarget(null, view, look)).toEqual({ x: 0, y: 0 });
    expect(leanTarget({ x: 480, y: 270 }, view, look)).toEqual({ x: 0, y: 0 });
  });

  it('leans by a share of the pointer offset', () => {
    expect(leanTarget({ x: 580, y: 230 }, view, look)).toEqual({ x: 25, y: -10 });
  });

  it('never leans further than the cap, even with the pointer outside the view', () => {
    const target = leanTarget({ x: 3000, y: 270 }, view, look);
    expect(target.x).toBeCloseTo(80);
    expect(target.y).toBeCloseTo(0);
    const diagonal = leanTarget({ x: 1480, y: 1270 }, view, look);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(80);
  });
});

describe('easeToward', () => {
  const from = { x: 0, y: 0 };
  const to = { x: 100, y: -50 };

  it('covers about two thirds of the gap in one smoothing time', () => {
    const after = easeToward(from, to, 100, 100);
    expect(after.x).toBeCloseTo(100 * (1 - Math.exp(-1)));
    expect(after.y).toBeCloseTo(-50 * (1 - Math.exp(-1)));
  });

  it('gives the same result however the time is split into frames', () => {
    let split = from;
    for (let i = 0; i < 6; i++) split = easeToward(split, to, 1000 / 144, 100);
    const whole = easeToward(from, to, 6000 / 144, 100);
    expect(split.x).toBeCloseTo(whole.x);
    expect(split.y).toBeCloseTo(whole.y);
  });

  it('jumps straight to the target with no smoothing, and stays put with no time', () => {
    expect(easeToward(from, to, 16, 0)).toEqual(to);
    expect(easeToward(from, to, 0, 100)).toEqual(from);
  });
});
