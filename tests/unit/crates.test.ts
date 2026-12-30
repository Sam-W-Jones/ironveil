import { describe, expect, it } from 'vitest';
import { RoomTemplateSchema } from '../../src/data/schemas';
import { buildArena, fixedCover, withoutCrate } from '../../src/sim/arena';
import { cratesOf } from '../../src/sim/crates';

const block = (x: number, y: number) => ({ x, y, w: 40, h: 40 });
const data = {
  id: 'yard',
  width: 1000,
  height: 600,
  wallThickness: 20,
  cover: [block(200, 100)],
  crates: [block(300, 100), block(700, 100), block(300, 450)],
  playerStart: { x: 500, y: 300 },
  kinds: ['fight'],
};
const room = RoomTemplateSchema.parse(data);

describe('crates in a room', () => {
  it('are solid beside its cover, and are told apart from what stands for good', () => {
    const arena = buildArena(room);
    expect(arena.cover).toHaveLength(4);
    expect(arena.crates.every((crate) => arena.cover.includes(crate))).toBe(true);
    expect(fixedCover(arena)).toEqual(room.cover);
  });

  it('go one by one, and leave the rest of the room as it was', () => {
    const arena = buildArena(room);
    const after = withoutCrate(arena, arena.crates[1]);
    expect(after.crates).toEqual([room.crates?.[0], room.crates?.[2]]);
    expect(after.cover).toHaveLength(3);
    // The stage knows the room by its walls, so it does not build it again.
    expect(after.walls).toBe(arena.walls);
    expect(after).not.toBe(arena);
  });

  it('stay broken in a room built again, and keep their place in the data', () => {
    const arena = buildArena(room, [1]);
    expect(arena.crates).toEqual([room.crates?.[0], room.crates?.[2]]);
    const memory = [{ index: 1, damage: 60, broken: true }];
    expect(cratesOf(arena, memory).map(({ index }) => index)).toEqual([0, 2]);
    expect(cratesOf(arena, memory)[1].rect).toBe(arena.crates[1]);
  });

  it('come back with the damage the run remembers, and no more', () => {
    const memory = [
      { index: 0, damage: 25, broken: false },
      { index: 1, damage: 60, broken: true },
    ];
    const crates = cratesOf(buildArena(room, [1]), memory);
    expect(crates.map(({ index, damage }) => [index, damage])).toEqual([
      [0, 25],
      [2, 0],
    ]);
    expect(
      crates.every(({ sinceHit, sinceBroken }) => sinceHit === null && sinceBroken === null),
    ).toBe(true);
  });

  it('are held to what cover is: inside the walls, and out of the doors', () => {
    const wrong = (crate: { x: number; y: number }) =>
      RoomTemplateSchema.safeParse({ ...data, crates: [{ ...crate, w: 40, h: 40 }] });
    expect(wrong({ x: 5, y: 100 }).error?.issues[0].path).toEqual(['crates', 0]);
    expect(wrong({ x: 480, y: 30 }).error?.issues[0].message).toContain('blocks a door');
    expect(wrong({ x: 300, y: 100 }).success).toBe(true);
  });
});
