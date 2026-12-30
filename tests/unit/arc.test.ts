import { describe, expect, it } from 'vitest';
import { circleMeetsArc, crossesRim, halfArc, type Arc } from '../../src/sim/arc';
import { Rng } from '../../src/sim/rng';
import { isClear } from '../../src/sim/sight';
import { room } from './patternRun';

const arc = (changes: Partial<Arc> = {}): Arc => ({
  ...{ x: 0, y: 0, reach: 100, heading: 0, half: halfArc(90) },
  ...changes,
});
const at = (angleDeg: number, distance: number): [number, number] => {
  const angle = (angleDeg * Math.PI) / 180;
  return [Math.cos(angle) * distance, Math.sin(angle) * distance];
};

describe('circleMeetsArc', () => {
  it('takes in what is inside, out to a touch past its reach', () => {
    expect(circleMeetsArc(50, 0, 1, arc())).toBe(true);
    expect(circleMeetsArc(104, 0, 5, arc())).toBe(true);
    expect(circleMeetsArc(105, 0, 5, arc())).toBe(false);
    expect(circleMeetsArc(-50, 0, 5, arc())).toBe(false);
  });

  it('takes in a circle that laps over its straight edge', () => {
    // 10 px beside the edge at 45°, 60 px out.
    const [ex, ey] = at(45, 60);
    const beside = [ex - 10 * Math.SQRT1_2, ey + 10 * Math.SQRT1_2] as const;
    expect(circleMeetsArc(...beside, 9.9, arc())).toBe(false);
    expect(circleMeetsArc(...beside, 10.1, arc())).toBe(true);
    expect(circleMeetsArc(beside[0], -beside[1], 10.1, arc())).toBe(true);
  });

  it('turns with its heading, past half a turn too', () => {
    expect(circleMeetsArc(...at(170, 50), 1, arc({ heading: Math.PI }))).toBe(true);
    expect(circleMeetsArc(...at(-170, 50), 1, arc({ heading: Math.PI }))).toBe(true);
    expect(circleMeetsArc(...at(-170, 50), 1, arc({ heading: 3 * Math.PI }))).toBe(true);
    expect(circleMeetsArc(...at(100, 50), 1, arc({ heading: Math.PI }))).toBe(false);
  });

  it('is a plain circle at 360°, and wide arcs reach behind', () => {
    for (let a = 0; a < 360; a += 30) {
      expect(circleMeetsArc(...at(a, 99), 1, arc({ half: halfArc(360) }))).toBe(true);
    }
    expect(circleMeetsArc(...at(130, 50), 1, arc({ half: halfArc(270) }))).toBe(true);
    expect(circleMeetsArc(...at(180, 50), 1, arc({ half: halfArc(270) }))).toBe(false);
  });

  it('agrees with a check of many points of the slice', () => {
    const rng = new Rng(4);
    let met = 0;
    for (let n = 0; n < 400; n++) {
      const half = halfArc(20 + rng.next() * 320);
      const slice = arc({ half });
      const [x, y] = [(rng.next() - 0.5) * 260, (rng.next() - 0.5) * 260];
      const radius = 3 + rng.next() * 20;
      let nearest = Infinity;
      for (let i = 0; i <= 120; i++) {
        const angle = -half + (2 * half * i) / 120;
        for (let r = 0; r <= 100; r += 2) {
          const gap = Math.hypot(Math.cos(angle) * r - x, Math.sin(angle) * r - y);
          nearest = Math.min(nearest, gap);
        }
      }
      // The points are up to about 3 px apart, so closer calls than that say nothing.
      if (Math.abs(nearest - radius) < 3) continue;
      expect(circleMeetsArc(x, y, radius, slice), `${x} ${y} ${radius}`).toBe(nearest < radius);
      if (nearest < radius) met += 1;
    }
    expect(met).toBeGreaterThan(50);
  });
});

describe('crossesRim', () => {
  const shield = arc({ reach: 26, half: halfArc(120) });

  it('sees a circle come in from the front, however fast', () => {
    expect(crossesRim(60, 0, 25, 0, 5, shield)).toBe(true);
    expect(crossesRim(300, 0, -300, 0, 5, shield)).toBe(true);
    expect(crossesRim(60, 0, 32, 0, 5, shield)).toBe(false);
  });

  it('lets by one from the side, one going out and one already inside', () => {
    expect(crossesRim(0, 60, 0, 20, 5, shield)).toBe(false);
    expect(crossesRim(-60, 0, 0, 0, 5, shield)).toBe(false);
    expect(crossesRim(28, 0, 60, 0, 5, shield)).toBe(false);
    expect(crossesRim(28, 0, 10, 0, 5, shield)).toBe(false);
    // It never reaches the rim at all.
    expect(crossesRim(60, 40, -60, 40, 5, shield)).toBe(false);
  });
});

describe('isClear', () => {
  const arena = room([{ x: 400, y: 400, w: 100, h: 100 }]);

  it('says whether a block is in the way, by the width of what flies', () => {
    expect(isClear({ x: 300, y: 450 }, { x: 600, y: 450 }, 0, arena)).toBe(false);
    expect(isClear({ x: 300, y: 450 }, { x: 390, y: 450 }, 0, arena)).toBe(true);
    expect(isClear({ x: 300, y: 395 }, { x: 600, y: 395 }, 4, arena)).toBe(true);
    expect(isClear({ x: 300, y: 395 }, { x: 600, y: 395 }, 6, arena)).toBe(false);
    expect(isClear({ x: 450, y: 300 }, { x: 450, y: 600 }, 0, arena)).toBe(false);
    // Past a corner, on the slant.
    expect(isClear({ x: 350, y: 440 }, { x: 440, y: 350 }, 0, arena)).toBe(true);
    expect(isClear({ x: 380, y: 440 }, { x: 440, y: 380 }, 0, arena)).toBe(false);
  });
});
