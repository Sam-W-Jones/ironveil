import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { growSectorMap, OPPOSITE, SIDES, type SectorMap } from '../../src/sim/map';
import { STREAM, streamRng } from '../../src/sim/rng';

const content = loadBuiltInContent();
const settings = defaultTuning().run;
const SEEDS = 1000;

const grow = (seed: number, index: number, shape = settings): SectorMap =>
  growSectorMap(streamRng(seed, STREAM.map, index), content.sectors[index]!, content, shape);

/** How many doors each room is from the start, worked out from the finished map. Rooms out of reach are left out. */
function doorsFromStart(map: SectorMap): Map<number, number> {
  const distance = new Map([[0, 0]]);
  for (const [id, doors] of distance) {
    for (const next of Object.values(map.rooms[id]!.doors)) {
      if (!distance.has(next)) distance.set(next, doors + 1);
    }
  }
  return distance;
}

/** The first thing wrong with a map, or null. One check for each seed would be thousands of assertions. */
function faultIn(map: SectorMap, index: number): string | null {
  const sector = content.sectors[index]!;
  const { rooms, cols, rows } = map;
  const count = (kind: string): number => rooms.filter((room) => room.kind === kind).length;
  if (rooms[0]!.kind !== 'start' || count('start') !== 1) return 'start';
  if (count('fight') !== sector.fights) return 'fights';
  if (count('bay') !== 1 || count('boss') !== 1 || count('elite') > 1) return 'dead ends';
  const distance = doorsFromStart(map);
  if (distance.size !== rooms.length) return 'a room out of reach';
  const squares = new Set(rooms.map(({ x, y }) => `${x},${y}`));
  if (squares.size !== rooms.length) return 'two rooms in one square';
  if (Math.min(...rooms.map(({ x }) => x)) !== 0 || Math.min(...rooms.map(({ y }) => y)) !== 0) {
    return 'not in the top left';
  }
  for (const [id, room] of rooms.entries()) {
    if (room.id !== id || room.x >= cols || room.y >= rows) return `room ${id}`;
    const boss = rooms.find(({ kind }) => kind === 'boss')!;
    if (room !== boss && distance.get(id)! >= distance.get(boss.id)!) return 'boss not farthest';
    const sides = SIDES.filter((side) => room.doors[side] !== undefined);
    if (['bay', 'boss', 'elite'].includes(room.kind) && sides.length !== 1) return 'not a dead end';
    for (const side of sides) {
      const next = rooms[room.doors[side]!]!;
      if (next.doors[OPPOSITE[side]] !== id) return 'a one-way door';
      const dx = side === 'east' ? 1 : side === 'west' ? -1 : 0;
      const dy = side === 'south' ? 1 : side === 'north' ? -1 : 0;
      if (next.x !== room.x + dx || next.y !== room.y + dy) return 'a door to the wrong square';
      if (next.templateId === room.templateId) return 'the same layout twice running';
    }
    // Side by side means joined.
    const beside = rooms.filter(({ x, y }) => Math.abs(x - room.x) + Math.abs(y - room.y) === 1);
    if (beside.length !== sides.length) return 'neighbours with no door';
    if (!content.rooms.get(room.templateId)!.kinds.includes(room.kind)) return 'the wrong layout';
    const fights = room.kind === 'start' || room.kind === 'bay';
    if ((room.encounterId === null) !== fights) return 'a fight where there is none, or none';
    if (room.encounterId === null) continue;
    const encounter = content.encounters.get(room.encounterId)!;
    if (!(encounter.kinds as string[]).includes(room.kind)) return 'the wrong fight';
    if (!encounter.sectors.includes(sector.id)) return 'a fight from another sector';
  }
  return null;
}

describe('a sector map', () => {
  it.each(content.sectors.map((sector, index) => [sector.id, index] as const))(
    'is sound for every one of a thousand seeds in %s',
    (_, index) => {
      const faults: string[] = [];
      for (let seed = 0; seed < SEEDS; seed++) {
        const fault = faultIn(grow(seed, index), index);
        if (fault) faults.push(`seed ${seed}: ${fault}`);
      }
      expect(faults).toEqual([]);
    },
  );

  it('is sound at both ends of the shape sliders', () => {
    for (const mapBranch of [0, 1]) {
      for (const mapLoop of [0, 1]) {
        for (let seed = 0; seed < 100; seed++) {
          const map = grow(seed, 1, { ...settings, mapBranch, mapLoop });
          expect(faultIn(map, 1), `${mapBranch} ${mapLoop} ${seed}`).toBeNull();
        }
      }
    }
  });

  it('has an elite room about as often as its sector says', () => {
    content.sectors.forEach(({ eliteChance }, index) => {
      let elites = 0;
      for (let seed = 0; seed < SEEDS; seed++) {
        if (grow(seed, index).rooms.some(({ kind }) => kind === 'elite')) elites += 1;
      }
      expect(Math.abs(elites / SEEDS - eliteChance)).toBeLessThan(0.05);
    });
  });

  it('is the same for the same seed, and another for another', () => {
    expect(grow(7, 2)).toEqual(grow(7, 2));
    const shapes = new Set<string>();
    for (let seed = 0; seed < 100; seed++) shapes.add(JSON.stringify(grow(seed, 0).rooms));
    expect(shapes.size).toBe(100);
  });

  it('uses every fight of its sector before any comes twice', () => {
    for (let seed = 0; seed < 100; seed++) {
      const fights = grow(seed, 0).rooms.flatMap(({ kind, encounterId }) =>
        kind === 'fight' ? [encounterId] : [],
      );
      expect(new Set(fights).size).toBe(
        Math.min(fights.length, content.sectors[0]!.encounters.fight.length),
      );
    }
  });
});

describe('streamRng', () => {
  it('gives each seed, purpose and index numbers of its own', () => {
    const first = new Set<number>();
    for (let seed = 0; seed < 50; seed++) {
      for (const stream of Object.values(STREAM)) {
        for (let index = 0; index < 3; index++) first.add(streamRng(seed, stream, index).next());
      }
    }
    expect(first.size).toBe(50 * Object.keys(STREAM).length * 3);
    expect(streamRng(5, 1, 2).next()).toBe(streamRng(5, 1, 2).next());
  });
});
