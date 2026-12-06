import { describe, expect, it } from 'vitest';
import {
  isCircleInRect,
  keepCircleInRect,
  overlapDepth,
  pushCircleOutOfRect,
} from '../../src/sim/collision';

const block = { x: 100, y: 100, w: 50, h: 40 };

describe('pushCircleOutOfRect', () => {
  it('leaves a circle that is clear of the block, or only touching it', () => {
    const clear = { x: 80, y: 120 };
    expect(pushCircleOutOfRect(clear, 10, block)).toBe(false);
    expect(clear).toEqual({ x: 80, y: 120 });
    const touching = { x: 90, y: 120 };
    expect(pushCircleOutOfRect(touching, 10, block)).toBe(false);
    expect(touching).toEqual({ x: 90, y: 120 });
  });

  it('pushes a circle straight back out of a face', () => {
    const pos = { x: 95, y: 120 };
    expect(pushCircleOutOfRect(pos, 10, block)).toBe(true);
    expect(pos.x).toBeCloseTo(90);
    expect(pos.y).toBe(120);
  });

  it('pushes a circle out of a corner along the diagonal', () => {
    const pos = { x: 95, y: 95 };
    pushCircleOutOfRect(pos, 10, block);
    expect(Math.hypot(pos.x - 100, pos.y - 100)).toBeCloseTo(10);
    expect(pos.x).toBeCloseTo(pos.y);
  });

  it.each([
    ['left', { x: 105, y: 120 }, { x: 90, y: 120 }],
    ['right', { x: 145, y: 120 }, { x: 160, y: 120 }],
    ['top', { x: 125, y: 103 }, { x: 125, y: 90 }],
    ['bottom', { x: 125, y: 137 }, { x: 125, y: 150 }],
  ])('moves a centre inside the block out of the nearest side: %s', (_side, start, end) => {
    const pos = { ...start };
    expect(pushCircleOutOfRect(pos, 10, block)).toBe(true);
    expect(pos).toEqual(end);
  });
});

describe('overlapDepth', () => {
  it('is the radius less the distance to the block, so 0 when touching', () => {
    expect(overlapDepth({ x: 80, y: 120 }, 10, block)).toBe(-10);
    expect(overlapDepth({ x: 90, y: 120 }, 10, block)).toBe(0);
    expect(overlapDepth({ x: 95, y: 95 }, 10, block)).toBeCloseTo(10 - 5 * Math.SQRT2);
  });

  it('adds the distance to the nearest side for a centre inside', () => {
    expect(overlapDepth({ x: 105, y: 120 }, 10, block)).toBe(15);
    expect(overlapDepth({ x: 100, y: 120 }, 10, block)).toBe(10);
  });
});

describe('keepCircleInRect', () => {
  const floor = { x: 0, y: 0, w: 200, h: 100 };

  it('leaves a circle that is inside', () => {
    const pos = { x: 50, y: 50 };
    expect(keepCircleInRect(pos, 10, floor)).toBe(false);
    expect(pos).toEqual({ x: 50, y: 50 });
  });

  it('pulls a circle back inside on each axis', () => {
    const pos = { x: -30, y: 95 };
    expect(keepCircleInRect(pos, 10, floor)).toBe(true);
    expect(pos).toEqual({ x: 10, y: 90 });
  });

  it('holds a circle at the middle of a rectangle too small for it', () => {
    const pos = { x: 3, y: 50 };
    keepCircleInRect(pos, 10, { x: 0, y: 0, w: 12, h: 100 });
    expect(pos).toEqual({ x: 6, y: 50 });
  });

  it('is matched by isCircleInRect', () => {
    expect(isCircleInRect({ x: 50, y: 50 }, 10, floor)).toBe(true);
    expect(isCircleInRect({ x: 10, y: 90 }, 10, floor)).toBe(true);
    expect(isCircleInRect({ x: 9, y: 50 }, 10, floor)).toBe(false);
    expect(isCircleInRect({ x: 6, y: 50 }, 10, { x: 0, y: 0, w: 12, h: 100 })).toBe(true);
  });
});
