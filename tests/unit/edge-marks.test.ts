import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { clearOf, edgeMark } from '../../src/game/edgeMarks';

describe('the arrow toward an enemy outside the view', () => {
  const tuning = defaultTuning();
  const { edgeInset } = tuning.runHud;
  const view = { x: 1000, y: 500, width: 960, height: 540, zoom: 1 };
  const mark = (x: number, y: number, zoom = 1) =>
    edgeMark({ x, y }, 14, { ...view, zoom }, tuning);

  it('is there only once none of the enemy can be seen', () => {
    expect(mark(1000, 500)).toBeNull();
    expect(mark(1000 + 480 + 13, 500)).toBeNull();
    expect(mark(1000 + 480 + 15, 500)).not.toBeNull();
    // Closer in, less of the room is in the view.
    expect(mark(1000 + 300, 500, 2)).not.toBeNull();
  });

  it('lies inside the edge, on the way to it', () => {
    expect(mark(2000, 500)).toMatchObject({ x: 960 - edgeInset, y: 270, angle: 0 });
    expect(mark(1000, -400)).toMatchObject({ x: 480, y: edgeInset });
    const corner = mark(2000, 1500)!;
    expect(corner.angle).toBeCloseTo(Math.PI / 4, 9);
    expect(corner.y).toBe(540 - edgeInset);
    expect(corner.x - 480).toBeCloseTo(corner.y - 270, 9);
  });

  it('is fainter the farther off the enemy is, but never gone', () => {
    const near = mark(1500, 500)!.strength;
    const far = mark(1900, 500)!.strength;
    expect(near).toBeGreaterThan(far);
    expect(mark(9000, 500)!.strength).toBeGreaterThan(0.2);
  });
});

describe('clearOf', () => {
  const v = { x: 0, y: 0, width: 960, height: 540, zoom: 1 };
  const panel = { left: 0, top: 440, right: 250, bottom: 540 };
  it('moves a mark out from under a panel, along the border, and keeps its angle', () => {
    const mark = { x: 100, y: 520, angle: 2, strength: 1 };
    const out = clearOf(mark, [panel], 10, v, 20);
    expect(out.angle).toBe(2);
    expect(out.x > 250 || out.y <= 430).toBe(true);
    expect(out.x >= 20 && out.y <= 520).toBe(true);
  });
  it('leaves a mark that is clear, and ignores an empty panel', () => {
    const mark = { x: 600, y: 520, angle: 0, strength: 1 };
    expect(clearOf(mark, [panel, { left: 0, top: 540, right: 0, bottom: 540 }], 10, v, 20)).toBe(
      mark,
    );
  });
});
