import { describe, expect, it } from 'vitest';
import { buildArena } from '../../src/sim/arena';
import { zoneRect } from '../../src/sim/doors';
import { SIDES } from '../../src/sim/map';
import { cutWall, doorwayOf } from '../../src/stage/doorways';

const arena = buildArena({
  id: 'test',
  width: 1000,
  height: 600,
  wallThickness: 24,
  cover: [],
  playerStart: { x: 500, y: 300 },
});
const settings = { doorWidth: 96, doorDepth: 36 };
const area = ({ w, h }: { w: number; h: number }): number => w * h;

describe('doorways', () => {
  it('lie in the wall, right behind the strip of floor that leaves by them', () => {
    for (const side of SIDES) {
      const zone = zoneRect(arena, side, settings);
      const hole = doorwayOf(arena, side, zone);
      const wall = arena.walls.find(
        ({ x, y, w, h }) =>
          hole.x >= x && hole.y >= y && hole.x + hole.w <= x + w && hole.y + hole.h <= y + h,
      );
      expect(wall, side).toBeDefined();
      expect(area(hole)).toBe(96 * 24);
    }
  });

  it('cut a wall in two and take nothing more', () => {
    const holes = SIDES.map((side) => doorwayOf(arena, side, zoneRect(arena, side, settings)));
    for (const wall of arena.walls) {
      const pieces = cutWall(wall, holes);
      expect(pieces).toHaveLength(2);
      const left = pieces.reduce((sum, piece) => sum + area(piece), 0);
      expect(left).toBe(area(wall) - 96 * 24);
    }
  });

  it('leave a wall without a door whole', () => {
    expect(cutWall(arena.walls[0]!, [])).toEqual([arena.walls[0]]);
  });
});
