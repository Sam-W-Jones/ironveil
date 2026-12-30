import { describe, expect, it } from 'vitest';
import { defaultTuning, tuningSpec } from '../../src/config/tuning';
import { buildArena } from '../../src/sim/arena';
import { bodyFits } from '../../src/sim/body';
import { arrivalAt } from '../../src/sim/doors';
import { growSectorMap, NO_TURN, SIDES, type SectorMap } from '../../src/sim/map';
import { STREAM, streamRng } from '../../src/sim/rng';
import { visit } from '../../src/sim/run';
import { currentRoom } from '../../src/sim/runState';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { roomOf, turnOf, turnRoom } from '../../src/sim/turn';
import { content, rooms, TURNS, turnName } from './layoutKit';
import { makeRun, wait } from './runWorlds';

/** Rooms turned over (plan, Phase 9): the layout is the same, seen the other way round. */

const settings = defaultTuning().run;
const grow = (seed: number, index: number, turns = true, shape = settings): SectorMap =>
  growSectorMap(
    streamRng(seed, STREAM.map, index),
    content.sectors[index]!,
    content,
    shape,
    turns ? streamRng(seed, STREAM.turns, index) : undefined,
  );

describe('a layout turned over', () => {
  it.each(rooms.map((room) => [room.id, room] as const))(
    '%s keeps all it has, in the order it has it, and turns back to what it was',
    (_, room) => {
      for (const turn of TURNS) {
        const turned = turnRoom(room, turn);
        expect(turned.cover, turnName(turn)).toHaveLength(room.cover.length);
        expect(turned.crates?.length).toBe(room.crates?.length);
        const [flipX, flipY] = [turn.flipX ? -1 : 1, turn.flipY ? -1 : 1];
        room.cover.forEach((block, i) => {
          const at = turned.cover[i]!;
          expect([at.w, at.h]).toEqual([block.w, block.h]);
          // The middle goes to the other side of the room's middle, along each way turned.
          expect(at.x + at.w / 2 - room.width / 2).toBeCloseTo(
            flipX * (block.x + block.w / 2 - room.width / 2),
            6,
          );
          expect(at.y + at.h / 2 - room.height / 2).toBeCloseTo(
            flipY * (block.y + block.h / 2 - room.height / 2),
            6,
          );
        });
        expect(turned.playerStart.x - room.width / 2).toBeCloseTo(
          flipX * (room.playerStart.x - room.width / 2),
          6,
        );
        expect(turned.playerStart.y - room.height / 2).toBeCloseTo(
          flipY * (room.playerStart.y - room.height / 2),
          6,
        );
        expect(turnRoom(turned, turn)).toEqual(room);
      }
      expect(turnRoom(room, NO_TURN)).toBe(room);
    },
  );

  it('turns a bay and a boss room whole, though a run never does', () => {
    const bay = content.rooms.get('bench-alcove')!;
    const flipped = turnRoom(bay, { flipX: true, flipY: true });
    expect(flipped.bay!.stands[0]).toEqual({
      x: bay.width - bay.bay!.stands[0]!.x,
      y: bay.height - bay.bay!.stands[0]!.y,
    });
    const boss = content.rooms.get('wide-floor')!;
    expect(turnRoom(boss, { flipX: true, flipY: false }).lift).toEqual({
      x: boss.width - boss.lift!.x,
      y: boss.lift!.y,
    });
  });

  it('has room for the mech wherever it comes in, in every room of every map', () => {
    const { max } = tuningSpec.player.bodyRadius;
    const { arriveInset } = tuningSpec.run;
    for (let seed = 0; seed < 40; seed++) {
      for (let index = 0; index < content.sectors.length; index++) {
        for (const room of grow(seed, index).rooms) {
          const arena = buildArena(roomOf(content, room));
          for (const side of SIDES) {
            for (const inset of [arriveInset.min, arriveInset.max]) {
              expect(
                bodyFits(arrivalAt(arena, side, inset), max, arena),
                `${seed} ${index} ${side}`,
              ).toBe(true);
            }
          }
          if (room.kind === 'start')
            expect(bodyFits(roomOf(content, room).playerStart, max, arena)).toBe(true);
        }
      }
    }
  });
});

describe('the turns of a map', () => {
  it('are drawn for every room, but only a plain fight and an elite room keep theirs', () => {
    const seen = new Map<string, number>();
    for (let seed = 0; seed < 300; seed++) {
      for (let index = 0; index < content.sectors.length; index++) {
        for (const { kind, turn } of grow(seed, index).rooms) {
          const name = `${kind} ${turn.flipX ? 'x' : ''}${turn.flipY ? 'y' : ''}`;
          seen.set(name, (seen.get(name) ?? 0) + 1);
        }
      }
    }
    for (const kind of ['start', 'bay', 'boss'])
      expect([...seen.keys()].filter((k) => k.startsWith(kind))).toEqual([`${kind} `]);
    const fights = ['fight ', 'fight x', 'fight y', 'fight xy'].map((name) => seen.get(name) ?? 0);
    const total = fights.reduce((sum, n) => sum + n, 0);
    // About a quarter each.
    for (const count of fights) expect(count / total).toBeGreaterThan(0.2);
    for (const count of fights) expect(count / total).toBeLessThan(0.3);
    expect([...seen.keys()].filter((k) => k.startsWith('elite')).length).toBe(4);
  });

  it('never change the shape of the map, whichever way they are drawn, or none', () => {
    const plain = (room: SectorMap['rooms'][number]) => ({ ...room, turn: NO_TURN });
    for (let seed = 0; seed < 50; seed++) {
      for (let index = 0; index < content.sectors.length; index++) {
        const base = grow(seed, index, false).rooms.map(plain);
        expect(grow(seed, index).rooms.map(plain)).toEqual(base);
        const other = growSectorMap(
          streamRng(seed, STREAM.map, index),
          content.sectors[index]!,
          content,
          settings,
          streamRng(seed + 1, STREAM.turns, index),
        );
        expect(other.rooms.map(plain)).toEqual(base);
        expect(grow(seed, index, false).rooms.every(({ turn }) => !turn.flipX && !turn.flipY)).toBe(
          true,
        );
      }
    }
  });

  it('are the same for the same seed, and follow the chance', () => {
    expect(grow(9, 1)).toEqual(grow(9, 1));
    const never = grow(9, 1, true, { ...settings, turnChance: 0 }).rooms;
    expect(never.every(({ turn }) => !turn.flipX && !turn.flipY)).toBe(true);
    const always = grow(9, 1, true, { ...settings, turnChance: 1 }).rooms;
    expect(always.filter(({ turn }) => turn.flipX && turn.flipY).length).toBe(
      always.filter(({ kind }) => kind === 'fight' || kind === 'elite').length,
    );
  });

  it('draw two numbers however a room is, so one room never moves the next', () => {
    const [a, b] = [streamRng(1, STREAM.turns, 0), streamRng(1, STREAM.turns, 0)];
    turnOf(a, 'fight', 0.5);
    turnOf(b, 'boss', 0.5);
    expect(a.state).toBe(b.state);
  });
});

describe('a turned room in a run', () => {
  /** A run, and a sector whose first plain fight has crates and is turned some way. */
  function crated() {
    for (let seed = 0; seed < 300; seed++) {
      const { world, run } = makeRun(seed);
      for (let sector = 0; sector < content.sectors.length; sector++) {
        // The one that visit goes to: the first of the easiest.
        visit(world, sector, 'fight');
        const room = currentRoom(run);
        visit(world, sector, 'start');
        const crates = content.rooms.get(room.templateId)!.crates?.length ?? 0;
        if (crates > 1 && (room.turn.flipX || room.turn.flipY)) return { world, run, room, sector };
      }
    }
    throw new Error('no turned room with crates');
  }

  it('is the world’s room, with its cover, its crates and its start turned together', () => {
    const { world, run, room, sector } = crated();
    expect(visit(world, sector, 'fight')).toBe(true);
    expect(run.roomId).toBe(room.id);
    const template = content.rooms.get(room.templateId)!;
    const turned = turnRoom(template, room.turn);
    expect(world.room).toEqual(turned);
    expect(world.room).not.toEqual(template);
    expect(world.arena.cover).toEqual([...turned.cover, ...turned.crates!]);
    expect(world.arena.crates).toEqual(turned.crates);
    expect(world.crates.map(({ rect }) => rect)).toEqual(turned.crates);
  });

  it('keeps a broken crate broken, by its place in the list, in the turned room too', () => {
    const { world, run, room, sector } = crated();
    const turned = roomOf(content, room);
    run.rooms[room.id]!.crates = [{ index: 1, damage: 60, broken: true }];
    visit(world, sector, 'fight');
    expect(world.arena.crates).toEqual(turned.crates!.filter((_, i) => i !== 1));
    expect(world.crates.map(({ index }) => index)).toEqual(
      turned.crates!.map((_, i) => i).filter((i) => i !== 1),
    );
    // Out and back again, it is the same room.
    visit(world, sector, 'start');
    visit(world, sector, 'fight');
    expect(world.arena.crates).toEqual(turned.crates!.filter((_, i) => i !== 1));
  });

  it('is the room a saved run comes back to', () => {
    const { world, run, room, sector } = crated();
    visit(world, sector, 'fight');
    wait(world, 3);
    const saved = takeSnapshot(world);
    if (!saved) throw new Error('no snapshot while the fight is on');
    const back = resumeRun({ tuning: defaultTuning(), content }, JSON.parse(JSON.stringify(saved)));
    expect(back.room).toEqual(roomOf(content, room));
    expect(back.arena.cover).toEqual(world.arena.cover);
    expect(run.roomId).toBe(room.id);
  });
});
