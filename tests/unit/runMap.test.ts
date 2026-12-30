import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { mapPicture } from '../../src/game/runMap';
import type { MapRoom } from '../../src/sim/map';
import type { Run } from '../../src/sim/runState';

const tuning = defaultTuning();

/** start - fight - boss, with a bay under the fight. */
const rooms: MapRoom[] = [
  { id: 0, kind: 'start', x: 0, y: 0, doors: { east: 1 } },
  { id: 1, kind: 'fight', x: 1, y: 0, doors: { west: 0, east: 2, south: 3 } },
  { id: 2, kind: 'boss', x: 2, y: 0, doors: { west: 1 } },
  { id: 3, kind: 'bay', x: 1, y: 1, doors: { north: 1 } },
].map(
  (room) => ({ ...room, templateId: '', encounterId: null, grade: null, prize: null }) as MapRoom,
);

const runAt = (roomId: number, visited: readonly number[]): Run =>
  ({
    map: { sectorId: '', rooms, cols: 3, rows: 2 },
    rooms: rooms.map(({ id }) => ({ visited: visited.includes(id) })),
    roomId,
  }) as unknown as Run;

describe('the map in the corner', () => {
  it('shows where you are, where you have been and what is next door, and no more', () => {
    const { cells, links } = mapPicture(runAt(0, [0]), tuning, 30);
    expect(cells.map(({ state, mark }) => [state, mark])).toEqual([
      ['here', null],
      ['unknown', null],
    ]);
    expect(links).toHaveLength(1);
  });

  it('marks the boss and the bay once you know of them', () => {
    const { cells, links } = mapPicture(runAt(1, [0, 1]), tuning, 30);
    expect(cells.map(({ state, mark }) => [state, mark])).toEqual([
      ['been', null],
      ['here', null],
      ['unknown', 'boss'],
      ['unknown', 'bay'],
    ]);
    expect(links).toHaveLength(3);
  });

  it('stays inside the view, and its rooms keep their places as it grows', () => {
    const early = mapPicture(runAt(0, [0]), tuning, 30);
    const late = mapPicture(runAt(1, [0, 1]), tuning, 30);
    expect(late.cells[0]).toMatchObject({ x: early.cells[0]!.x, y: early.cells[0]!.y });
    for (const { x, y, width, height } of late.cells) {
      expect(x).toBeGreaterThan(tuning.view.width / 2);
      expect(x + width).toBeLessThanOrEqual(tuning.view.width - tuning.hud.margin);
      expect(y + height).toBeLessThanOrEqual(late.bottom);
    }
  });
});
