import { describe, expect, it } from 'vitest';
import { CRATES_PER_ROOM, RoomTemplateSchema } from '../../src/data/schemas';
import { turnRoom } from '../../src/sim/turn';
import {
  content,
  coverShare,
  fightRooms,
  NEW_LAYOUTS,
  rooms,
  shapeOf,
  TURNS,
  turnName,
} from './layoutKit';

/** The layouts of rooms (plan, Phase 9): how many, how unlike, how much cover and where the crates are. */

const newOnes = rooms.filter(({ id }) => NEW_LAYOUTS.includes(id));
const withCrates = fightRooms.filter(({ crates }) => crates !== undefined);

describe('the layouts for fights', () => {
  it('number ten more than before, and are all in a sector', () => {
    expect(newOnes).toHaveLength(10);
    expect(fightRooms.length).toBeGreaterThanOrEqual(21);
    const named = new Set(
      content.sectors.flatMap(({ rooms: list, bosses }) => [
        ...list,
        ...bosses.map(({ roomId }) => roomId),
      ]),
    );
    for (const { id } of rooms) expect(named.has(id), id).toBe(true);
  });

  it.each(newOnes.map((room) => [room.id, room] as const))(
    '%s has from 8 to 14% of its floor under cover, crates counted',
    (_, room) => {
      expect(coverShare(room)).toBeGreaterThanOrEqual(0.08);
      expect(coverShare(room)).toBeLessThanOrEqual(0.14);
      // Without its crates it is still a room with cover in it.
      const bare = { ...room, crates: [] };
      expect(coverShare(bare)).toBeGreaterThan(0.06);
    },
  );

  it('differ in size, within the sizes of the twelve before', () => {
    const before = rooms.filter(
      ({ id, kinds }) =>
        !NEW_LAYOUTS.includes(id) && !kinds.includes('bay') && !kinds.includes('boss'),
    );
    expect(before).toHaveLength(12);
    const widths = before.map(({ width }) => width);
    const heights = before.map(({ height }) => height);
    for (const { id, width, height } of newOnes) {
      expect(width, id).toBeGreaterThanOrEqual(Math.min(...widths));
      expect(width, id).toBeLessThanOrEqual(Math.max(...widths));
      expect(height, id).toBeGreaterThanOrEqual(Math.min(...heights));
      expect(height, id).toBeLessThanOrEqual(Math.max(...heights));
    }
    expect(
      new Set(newOnes.map(({ width, height }) => `${width}x${height}`)).size,
    ).toBeGreaterThanOrEqual(6);
  });

  it.each(newOnes.map((room) => [room.id, room] as const))(
    '%s is not even on either side',
    (_, room) => {
      const shape = shapeOf(room);
      for (const turn of TURNS.slice(1)) {
        expect(shapeOf(turnRoom(room, turn)), turnName(turn)).not.toBe(shape);
      }
    },
  );

  it('are no two alike, turned any way', () => {
    const seen = new Map<string, string>();
    for (const room of fightRooms) {
      for (const turn of TURNS) {
        const shape = shapeOf(turnRoom(room, turn));
        const other = seen.get(shape);
        expect(
          other === undefined || other === room.id,
          `${room.id} ${turnName(turn)} is ${other}`,
        ).toBe(true);
        seen.set(shape, room.id);
      }
    }
  });
});

describe('the crates of layouts', () => {
  it('are in about half of the layouts for fights, 2 to 6 of them, and the start has at most two', () => {
    expect(withCrates.length / fightRooms.length).toBeGreaterThan(0.4);
    expect(withCrates.length / fightRooms.length).toBeLessThan(0.65);
    for (const { id, crates } of withCrates) {
      expect(crates!.length, id).toBeGreaterThanOrEqual(CRATES_PER_ROOM.least);
      expect(crates!.length, id).toBeLessThanOrEqual(CRATES_PER_ROOM.most);
    }
    expect(content.rooms.get('four-blocks')!.crates).toHaveLength(2);
  });

  it('are in no bay, and in no boss room but the one made for a boss that breaks them', () => {
    for (const room of rooms) {
      if (room.kinds.includes('bay') || room.kinds.includes('boss')) {
        const count = room.id === 'long-yard' ? 6 : undefined;
        expect(room.crates?.length, room.id).toBe(count);
      }
    }
  });

  it('are refused where the plan says so', () => {
    const base = {
      id: 'test',
      kinds: ['fight'],
      width: 1000,
      height: 600,
      wallThickness: 24,
      cover: [{ x: 300, y: 100, w: 40, h: 40 }],
      playerStart: { x: 500, y: 300 },
    };
    const crate = (x: number, y: number, w = 50, h = 50) => ({ x, y, w, h });
    const refused = (over: object): string =>
      RoomTemplateSchema.safeParse({ ...base, ...over }).error?.issues[0]?.message ?? '';
    const two = [crate(600, 100), crate(700, 450)];
    expect(refused({ crates: two })).toBe('');
    expect(
      refused({
        crates: [
          ...two,
          crate(800, 300),
          crate(800, 100),
          crate(100, 400),
          crate(100, 100),
          crate(400, 450),
        ],
      }),
    ).toContain('at most 6');
    expect(refused({ crates: [crate(600, 100, 30), crate(700, 450)] })).toContain('from 40 to 90');
    expect(refused({ crates: [crate(600, 100, 50, 100), crate(700, 450)] })).toContain(
      'from 40 to 90',
    );
    expect(refused({ crates: [crate(310, 110), crate(700, 450)] })).toContain('overlaps');
    expect(refused({ crates: [crate(600, 100), crate(620, 120)] })).toContain('overlaps');
    // A crate may stand against other cover, as one that fills a gap in a wall does.
    expect(refused({ crates: [crate(340, 100, 40, 40), crate(700, 450)] })).toBe('');
    expect(refused({ kinds: ['start'], crates: [...two, crate(800, 300)] })).toContain('at most 2');
    expect(refused({ kinds: ['fight', 'start'], crates: two })).toBe('');
  });

  it('never stand where a door is, whatever turn the room has', () => {
    for (const room of withCrates) {
      for (const turn of TURNS) {
        const turned = turnRoom(room, turn);
        expect(RoomTemplateSchema.safeParse(turned).success, `${room.id} ${turnName(turn)}`).toBe(
          true,
        );
      }
    }
  });
});
