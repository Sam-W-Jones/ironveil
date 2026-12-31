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

const runAt = (
  roomId: number,
  visited: readonly number[],
  cleared: readonly number[] = [],
  of: readonly MapRoom[] = rooms,
): Run =>
  ({
    map: { sectorId: '', rooms: of, cols: 3, rows: 2 },
    rooms: of.map(({ id }) => ({ visited: visited.includes(id), cleared: cleared.includes(id) })),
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

  it("shows what a fight pays from when you know of its room until it is won, and an elite room's mark as long", () => {
    const paid = rooms.map((room) => (room.kind === 'fight' ? { ...room, prize: 'arms' } : room));
    const marks = (run: Run) => mapPicture(run, tuning, 30).cells.map(({ mark }) => mark);
    expect(marks(runAt(0, [0], [], paid as MapRoom[]))).toEqual([null, 'arms']);
    // While you fight for it, and not after.
    expect(marks(runAt(1, [0, 1], [], paid as MapRoom[]))[1]).toBe('arms');
    expect(marks(runAt(1, [0, 1], [1], paid as MapRoom[]))[1]).toBeNull();
    const elite = paid.map((room) =>
      room.id === 1 ? { ...room, kind: 'elite', prize: null } : room,
    );
    expect(marks(runAt(0, [0], [], elite as MapRoom[]))).toEqual([null, 'elite']);
    expect(marks(runAt(1, [0, 1], [1], elite as MapRoom[]))).toEqual([null, null, 'boss', 'bay']);
  });

  it('keeps the marks of the boss and the bay, to find the way back by', () => {
    const { cells } = mapPicture(runAt(1, [0, 1, 2, 3], [1, 2]), tuning, 30);
    expect(cells.map(({ mark }) => mark)).toEqual([null, null, 'boss', 'bay']);
  });

  it('has a bar across each door of the room you are in while its fight is to be won, and none elsewhere', () => {
    const fought = rooms.map((room) =>
      room.kind === 'fight' || room.kind === 'boss' ? { ...room, encounterId: 'some' } : room,
    );
    const drawn = (run: Run) => mapPicture(run, tuning, 30);
    expect(drawn(runAt(0, [0], [], fought)).bars).toEqual([]);
    const { bars, links } = drawn(runAt(1, [0, 1], [], fought));
    expect(bars).toHaveLength(3);
    // Each crosses its own link in the middle, clear of the rooms beside it.
    bars.forEach(({ x0, y0, x1, y1 }, i) => {
      const link = links[i]!;
      expect([(x0 + x1) / 2, (y0 + y1) / 2]).toEqual([
        (link.x0 + link.x1) / 2,
        (link.y0 + link.y1) / 2,
      ]);
      expect((x1 - x0) * (link.x1 - link.x0) + (y1 - y0) * (link.y1 - link.y0)).toBe(0);
      expect(Math.hypot(x1 - x0, y1 - y0)).toBe(tuning.runHud.lockedBar);
    });
    // Only its own doors: not those between two rooms you have left.
    expect(drawn(runAt(2, [0, 1, 2], [1], fought)).bars).toHaveLength(1);
    expect(drawn(runAt(1, [0, 1], [1], fought)).bars).toEqual([]);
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
