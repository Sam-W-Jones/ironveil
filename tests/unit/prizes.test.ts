import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { PRIZE_IDS, type PrizeId } from '../../src/data/schemas';
import { offlineSlots } from '../../src/sim/armour';
import { growSectorMap, gradeAt, OPPOSITE, type SectorMap } from '../../src/sim/map';
import { dealPrizes, PRIZES, prizeRng } from '../../src/sim/prizes';
import { fitSalvage, removePart } from '../../src/sim/refit';
import { visit } from '../../src/sim/run';
import { currentRoom } from '../../src/sim/runState';
import { STREAM, streamRng } from '../../src/sim/rng';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { leaveBy, goTo, makeRun, press, roomOf, setLoot, win, doorSides } from './runWorlds';
import type { World } from '../../src/sim/world';

const content = loadBuiltInContent();
const tuning = defaultTuning();
const SEEDS = 300;

const deal = (seed: number, index: number, weights = tuning.prizes): SectorMap =>
  dealPrizes(
    growSectorMap(streamRng(seed, STREAM.map, index), content.sectors[index]!, content, tuning.run),
    prizeRng(seed, index),
    weights,
    index === 0,
  );

describe('dealing prizes', () => {
  it('knows every prize the content does', () => {
    expect(PRIZES).toEqual(PRIZE_IDS);
  });

  it('gives every plain fight one, and nothing else', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const room of deal(seed, 1).rooms) {
        expect(room.prize !== null, `${seed} ${room.kind}`).toBe(room.kind === 'fight');
      }
    }
  });

  it('is the same for a seed, and leaves the map as it was', () => {
    const bare = growSectorMap(
      streamRng(9, STREAM.map, 0),
      content.sectors[0]!,
      content,
      tuning.run,
    );
    expect(deal(9, 0)).toEqual(deal(9, 0));
    expect(deal(9, 0).rooms.map((room) => ({ ...room, prize: null }))).toEqual(bare.rooms);
  });

  it('never gives two rooms one room leads to the same prize, here', () => {
    for (let index = 0; index < content.sectors.length; index++) {
      for (let seed = 0; seed < SEEDS; seed++) {
        const map = deal(seed, index);
        for (const room of map.rooms) {
          const next = Object.values(room.doors)
            .map((id) => map.rooms[id]!.prize)
            .filter((prize) => prize !== null);
          expect(new Set(next).size, `${index} ${seed} room ${room.id}`).toBe(next.length);
        }
      }
    }
  });

  it('puts arms next to the start in the first sector, whatever the seed', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const map = deal(seed, 0);
      const next = Object.values(map.rooms[0]!.doors).map((id) => map.rooms[id]!);
      const fights = next.filter(({ kind }) => kind === 'fight');
      expect(
        fights.some(({ prize }) => prize === 'arms'),
        `seed ${seed}`,
      ).toBe(true);
      if (fights.length === 1) expect(fights[0]!.prize).toBe('arms');
    }
  });

  it('follows the weights, and leaves out a prize with none', () => {
    const none = { ...tuning.prizes, repair: 0, cache: 0, scrap: 0 };
    const seen = new Set<PrizeId>();
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const { prize } of deal(seed, 2, none).rooms) if (prize) seen.add(prize);
    }
    expect([...seen].sort()).toEqual(['arms', 'frame', 'systems']);
    // With every weight at 0 it still deals something rather than failing.
    const zero = Object.fromEntries(PRIZE_IDS.map((id) => [id, 0])) as typeof none;
    expect(() => deal(1, 2, { ...none, ...zero })).not.toThrow();
  });

  it('comes up about as the weights say, over a thousand maps', () => {
    const counts = new Map<PrizeId, number>();
    let total = 0;
    for (let seed = 0; seed < 1000; seed++) {
      for (const { prize } of deal(seed, 2).rooms) {
        if (!prize) continue;
        counts.set(prize, (counts.get(prize) ?? 0) + 1);
        total += 1;
      }
    }
    // Keeping neighbours apart pulls the commonest down a little, so the bounds are wide.
    expect(counts.get('arms')! / total).toBeGreaterThan(0.2);
    expect(counts.get('scrap')! / total).toBeGreaterThan(0.08);
    expect(counts.get('cache')! / total).toBeGreaterThan(0.05);
    expect(counts.get('cache')! / total).toBeLessThan(0.15);
  });
});

describe('grades', () => {
  it('rise with the doors from the start, in thirds', () => {
    expect([1, 2, 3, 4, 5].map((doors) => gradeAt(doors, 6))).toEqual([1, 1, 2, 2, 3]);
    expect([1, 2, 3].map((doors) => gradeAt(doors, 4))).toEqual([1, 2, 3]);
    expect(gradeAt(1, 2)).toBe(2);
  });

  it('are on every plain fight of a map, and no other room', () => {
    for (let seed = 0; seed < 50; seed++) {
      for (const room of deal(seed, 0).rooms) {
        expect(room.grade !== null).toBe(room.kind === 'fight');
      }
    }
  });
});

/** Made-up grades for the first sector's fights: `grades` maps a fight's id to its grade. */
function gradedMap(grades: Record<string, 1 | 2 | 3>, seed: number): SectorMap {
  const made = loadBuiltInContent();
  for (const [id, grade] of Object.entries(grades)) made.encounters.get(id)!.grade = grade;
  const sector = made.sectors[0]!;
  const shape = { ...sector, encounters: { ...sector.encounters, fight: Object.keys(grades) } };
  return growSectorMap(streamRng(seed, STREAM.map, 0), shape, made, tuning.run);
}

describe('fights by grade', () => {
  const all = loadBuiltInContent().sectors[0]!.encounters.fight;
  const spread = Object.fromEntries(all.map((id, i) => [id, ((i % 3) + 1) as 1 | 2 | 3])) as Record<
    string,
    1 | 2 | 3
  >;

  /** Whether every fight of a grade has a room of the map. */
  const allUsed = (map: SectorMap, grades: Record<string, 1 | 2 | 3>, grade: number): boolean =>
    all.every((id) => grades[id] !== grade || map.rooms.some((room) => room.encounterId === id));

  it('come from the fights of the room grade, until those are used up', () => {
    let own = 0;
    for (let seed = 0; seed < 100; seed++) {
      const map = gradedMap(spread, seed);
      for (const room of map.rooms) {
        if (room.kind !== 'fight') continue;
        if (spread[room.encounterId!] === room.grade) own += 1;
        else expect(allUsed(map, spread, room.grade!), `${seed} room ${room.id}`).toBe(true);
      }
    }
    expect(own).toBeGreaterThan(400);
  });

  it('take the nearest grade, the lower first, where a grade has none', () => {
    const noMiddle = Object.fromEntries(all.map((id, i) => [id, i % 2 ? 3 : 1])) as Record<
      string,
      1 | 2 | 3
    >;
    let middles = 0;
    for (let seed = 0; seed < 100; seed++) {
      const map = gradedMap(noMiddle, seed);
      for (const room of map.rooms) {
        if (room.grade !== 2) continue;
        middles += 1;
        if (noMiddle[room.encounterId!] !== 1) expect(allUsed(map, noMiddle, 1)).toBe(true);
      }
    }
    expect(middles).toBeGreaterThan(0);
    const onlyHigh = Object.fromEntries(all.map((id) => [id, 3])) as Record<string, 1 | 2 | 3>;
    for (const room of gradedMap(onlyHigh, 3).rooms) {
      if (room.kind === 'fight') expect(onlyHigh[room.encounterId!]).toBe(3);
    }
  });

  it('never come twice while the sector has one that has not come', () => {
    for (let seed = 0; seed < 100; seed++) {
      const fights = gradedMap(spread, seed).rooms.flatMap(({ kind, encounterId }) =>
        kind === 'fight' ? [encounterId] : [],
      );
      expect(new Set(fights).size, `${seed}`).toBe(fights.length);
    }
  });
});

/** A run standing in a plain fight room that pays `prize`, with the fight won. */
function won(prize: PrizeId, seed = 1, before?: (world: World) => void) {
  const { world, run } = makeRun(seed);
  const room = run.map.rooms.find(({ kind }) => kind === 'fight')!;
  (room as { prize: PrizeId }).prize = prize;
  goTo(world, room.id);
  before?.(world);
  win(world);
  return { world, run };
}

const slotsOf = (world: World): string[] =>
  world.floor.items.map(({ partId }) => world.content.parts.get(partId)!.slot);

describe('paying a prize', () => {
  it.each([
    ['arms', ['arm']],
    ['frame', ['core', 'legs']],
    ['systems', ['head', 'back']],
  ] as const)('%s lays down one part of its kinds, every time', (prize, kinds) => {
    for (let seed = 1; seed <= 20; seed++) {
      const { world } = won(prize, seed);
      const slots = slotsOf(world);
      expect(slots, `${prize} ${seed}`).toHaveLength(1);
      expect(kinds).toContain(slots[0]);
      expect(world.floor.items[0]!.offer).toBeUndefined();
    }
  });

  it('prefers a part that is not worn', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { world } = won('arms', seed);
      const { leftArm, rightArm } = world.player.build;
      expect([leftArm, rightArm]).not.toContain(world.floor.items[0]!.partId);
    }
  });

  it('a cache lays down two parts for different kinds of slot', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { world } = won('cache', seed);
      const slots = slotsOf(world);
      expect(slots, `${seed}`).toHaveLength(2);
      expect(new Set(slots).size).toBe(2);
    }
  });

  it('a repair brings one offline part back and mends pips on top of a cleared room', () => {
    for (const repairPips of [0, 1, 2]) {
      const { world } = won('repair', 1, ({ player, tuning }) => {
        tuning.prizes.repairPips = repairPips;
        player.armour.lost = 3;
        player.armour.offline.leftArm = true;
        player.armour.offline.head = true;
      });
      const { armour } = world.player;
      expect(offlineSlots(armour)).toHaveLength(1);
      expect(armour.lost).toBe(Math.max(0, 3 - world.tuning.run.clearPips - repairPips));
      expect(world.floor.items).toHaveLength(0);
    }
  });

  it('a repair with nothing offline mends every pip, whatever the tuning says', () => {
    const { world } = won('repair', 1, ({ player, tuning }) => {
      tuning.prizes.repairPips = 0;
      tuning.run.clearPips = 0;
      player.armour.lost = 3;
    });
    expect(world.player.armour.lost).toBe(0);
  });

  it('scrap comes to what its sector says, and lays nothing down', () => {
    const { world, run } = won('scrap', 1, (at) => (at.run!.scrap = 2));
    expect(run.scrap).toBe(2 + world.content.sectors[0]!.scrap);
    expect(world.floor.items).toHaveLength(0);
    const { sectors } = world.content;
    // Enough for an upgrade, in every sector.
    for (const { scrap } of sectors) {
      expect(scrap).toBeGreaterThanOrEqual(world.tuning.scrap.upgradeCost);
    }
  });

  it('every other prize mends what a cleared room does, and no more', () => {
    const { world } = won('arms', 1, ({ player }) => {
      player.armour.lost = 3;
      player.armour.offline.back = true;
    });
    expect(world.player.armour.lost).toBe(3 - world.tuning.run.clearPips);
    expect(offlineSlots(world.player.armour)).toEqual(['back']);
  });

  it('is paid whatever the chance of a part from a kill, and kills still drop their own', () => {
    const { world } = won('arms', 2, (made) => setLoot(made, 1));
    // Each kill drops one at the odds, one more for the prize.
    expect(world.floor.items.length).toBe(world.run!.stats.kills + 1);
  });
});

/** A run that has won its first sector's elite room. */
function atElite(seed = 1) {
  const { world, run } = makeRun(seed);
  goTo(world, roomOf(run, 'elite')!);
  win(world);
  return { world, run };
}

const offered = (world: World) => world.floor.items.filter(({ offer }) => offer);

describe("an elite room's choice", () => {
  it('is two parts for different kinds of slot, none of them worn', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { world, run } = atElite(seed);
      const items = offered(world);
      expect(items, `${seed}`).toHaveLength(2);
      expect(new Set(slotsOf(world)).size).toBe(2);
      for (const { partId } of items)
        expect(Object.values(world.player.build)).not.toContain(partId);
      expect(run.rooms[run.roomId]!.offers).toEqual(items.map(({ partId }) => partId));
      // And side by side, not one on the other.
      expect(Math.hypot(items[0]!.x - items[1]!.x, items[0]!.y - items[1]!.y)).toBeGreaterThan(
        world.tuning.salvage.ringRadius,
      );
    }
  });

  it('is of the elite tiers, and an elite there drops nothing more by chance', () => {
    const { world, run } = makeRun(3);
    goTo(world, roomOf(run, 'elite')!);
    setLoot(world, 1);
    win(world);
    expect(world.floor.items.filter(({ offer }) => !offer).length).toBeLessThanOrEqual(
      run.stats.kills,
    );
    const elites = world.floor.items.length - 2;
    // Plain enemies may still drop theirs at the odds of 1 here, but never an elite's.
    expect(elites).toBeLessThan(run.stats.kills);
    for (const { partId } of offered(world)) {
      expect(world.content.parts.get(partId)!.tier).not.toBe('civil');
    }
  });

  it('is the same for the same seed and mech', () => {
    const ids = (seed: number) => offered(atElite(seed).world).map(({ partId }) => partId);
    expect(ids(5)).toEqual(ids(5));
  });

  it('goes with the other once one is fitted, and stays gone when it is put down again', () => {
    const { world } = atElite(2);
    const [first] = offered(world);
    const slot = first!.partId && world.content.parts.get(first!.partId)!.slot;
    const target = slot === 'arm' ? 'leftArm' : slot;
    expect(fitSalvage(world, first!.id, target as 'core')).toBe(true);
    expect(offered(world)).toHaveLength(0);
    const out = removePart(world, target as 'core');
    if (out) expect(out.offer).toBeUndefined();
    expect(offered(world)).toHaveLength(0);
  });

  it('is still there after leaving and coming back, and still one or the other', () => {
    const { world, run } = atElite(2);
    const before = offered(world).map(({ partId, x, y }) => [partId, x, y]);
    const door = doorSides(world)[0]!;
    leaveBy(world, door);
    expect(offered(world)).toHaveLength(0);
    leaveBy(world, OPPOSITE[door]);
    expect(run.roomId).toBe(roomOf(run, 'elite'));
    expect(offered(world).map(({ partId, x, y }) => [partId, x, y])).toEqual(before);
    const [first] = offered(world);
    const slot = world.content.parts.get(first!.partId)!.slot;
    fitSalvage(world, first!.id, (slot === 'arm' ? 'leftArm' : slot) as 'core');
    expect(offered(world)).toHaveLength(0);
  });

  it('survives a save in the room, offer and all', () => {
    const { world } = atElite(4);
    const snapshot = takeSnapshot(world)!;
    const loaded = resumeRun(
      { tuning: defaultTuning(), content: loadBuiltInContent() },
      JSON.parse(JSON.stringify(snapshot)),
    );
    expect(offered(loaded)).toHaveLength(2);
    expect(offered(loaded)).toEqual(offered(world));
    const [first] = offered(loaded);
    const slot = loaded.content.parts.get(first!.partId)!.slot;
    expect(fitSalvage(loaded, first!.id, (slot === 'arm' ? 'leftArm' : slot) as 'core')).toBe(true);
    expect(offered(loaded)).toHaveLength(0);
    press(loaded);
  });
});

it('lets the panel go to any fight of a sector, the easier ones first', () => {
  const { world, run } = makeRun(3);
  const grades: number[] = [];
  const ids = new Set<number>();
  for (let nth = 0; nth < content.sectors[0]!.fights; nth++) {
    expect(visit(world, 0, 'fight', nth)).toBe(true);
    grades.push(currentRoom(run).grade!);
    ids.add(run.roomId);
  }
  expect(ids.size).toBe(grades.length);
  expect(grades).toEqual([...grades].sort());
  expect(visit(world, 0, 'fight', grades.length)).toBe(false);
});
