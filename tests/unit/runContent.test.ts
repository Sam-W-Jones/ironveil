import { describe, expect, it } from 'vitest';
import { loadBuiltInContent, parseContent } from '../../src/data/content';
import builds from '../../src/data/builds.json';
import encounters from '../../src/data/encounters.json';
import elites from '../../src/data/elites.json';
import enemies from '../../src/data/enemies.json';
import loot from '../../src/data/loot.json';
import parts from '../../src/data/parts.json';
import patterns from '../../src/data/patterns.json';
import room from '../../src/data/room.json';
import rooms from '../../src/data/rooms.json';
import sectors from '../../src/data/sectors.json';

/** Looser than the files themselves, so a test can leave a field out or add one. */
interface Room {
  id: string;
  kinds: string[];
  cover: { x: number; y: number; w: number; h: number }[];
  playerStart: { x: number; y: number };
  bay?: { bench: Room['cover'][number]; stands: { x: number; y: number }[] };
  lift?: { x: number; y: number };
}
interface Wave {
  enemies: { enemyId: string; count: number; elite?: string }[];
  nextWhenLeft?: number;
  nextAfterMs?: number;
}
interface Files {
  rooms: Room[];
  encounters: { id: string; kinds: string[]; sectors: string[]; waves: Wave[] }[];
  sectors: {
    id: string;
    fights: number;
    eliteChance: number;
    rooms: string[];
    encounters: { fight: string[]; elite: string[] };
    bossEncounterId: string;
    floorTint: string;
  }[];
}

const byId = <T extends { id: string }>(defs: T[], id: string): T => defs.find((d) => d.id === id)!;

/** Loads the shipped files with one change. */
function load(change: (files: Files) => void) {
  const run = structuredClone({ rooms, encounters, sectors }) as Files;
  change(run);
  return parseContent({ patterns, enemies, elites, room, parts, builds, loot, ...run });
}

describe("the run's built-in content", () => {
  it('has three sectors, in order, and a dozen fights or more', () => {
    const content = loadBuiltInContent();
    expect(content.sectors.map(({ id }) => id)).toEqual([
      'upper-yards',
      'middle-halls',
      'deep-floor',
    ]);
    expect(content.encounters.size).toBeGreaterThanOrEqual(12);
  });

  it('gives each sector a dark floor of its own', () => {
    const tints = loadBuiltInContent().sectors.map(({ floorTint }) => floorTint);
    expect(new Set(tints).size).toBe(tints.length);
    for (const tint of tints) {
      const channels = [1, 3, 5].map((at) => parseInt(tint.slice(at, at + 2), 16));
      expect(Math.max(...channels), tint).toBeLessThan(0x30);
    }
  });

  it('loads as it is through the change-making helper', () => {
    expect(() => load(() => {})).not.toThrow();
  });
});

describe('parseContent rejects a room template', () => {
  it.each([
    ['north', { x: 600, y: 24, w: 40, h: 40 }],
    ['east', { x: 1130, y: 340, w: 40, h: 40 }],
    ['south', { x: 660, y: 600, w: 40, h: 40 }],
    ['west', { x: 100, y: 300, w: 40, h: 40 }],
  ])('with cover in front of the %s door', (_, block) => {
    expect(() => load((f) => byId(f.rooms, 'staggered-pillars').cover.push(block))).toThrow(
      /blocks a door/,
    );
  });

  it('with cover too close to where the mech starts, the lift or a stand', () => {
    const at = ({ x, y }: { x: number; y: number }) => ({ x: x + 20, y, w: 16, h: 16 });
    for (const [id, spot] of [
      ['four-blocks', byId(rooms as Room[], 'four-blocks').playerStart],
      ['wide-floor', byId(rooms as Room[], 'wide-floor').lift!],
      ['bench-hall', byId(rooms as Room[], 'bench-hall').bay!.stands[1]!],
    ] as const) {
      expect(() => load((f) => byId(f.rooms, id).cover.push(at(spot))), id).toThrow(
        /less than 40 px from a place a mech must stand/,
      );
    }
  });

  it('with a stand in the wall', () => {
    const bad = (f: Files) => (byId(f.rooms, 'bench-hall').bay!.stands[0]!.x = 30);
    expect(() => load(bad)).toThrow(/40 px clear of the walls/);
  });

  it('with a bench outside the walls, or in front of a door', () => {
    const bench = (f: Files) => byId(f.rooms, 'bench-hall').bay!.bench;
    expect(() => load((f) => (bench(f).x = 0))).toThrow(/the bench must sit inside the walls/);
    expect(() => load((f) => (bench(f).x = 60))).toThrow(/blocks a door/);
  });

  it('that is a bay with no bench, a boss room with no lift, or has one it does not need', () => {
    expect(() => load((f) => delete byId(f.rooms, 'bench-hall').bay)).toThrow(/bench and stands/);
    expect(() => load((f) => delete byId(f.rooms, 'wide-floor').lift)).toThrow(/has a lift/);
    expect(() => load((f) => (byId(f.rooms, 'steps').lift = { x: 700, y: 320 }))).toThrow(
      /has a lift/,
    );
  });
});

describe('parseContent rejects a bay or boss template', () => {
  it('that suits another kind of room too', () => {
    for (const id of ['bench-hall', 'wide-floor']) {
      const bad = (f: Files) => byId(f.rooms, id).kinds.push('fight');
      expect(() => load(bad), id).toThrow(/suits that kind alone/);
    }
  });
});

describe('parseContent rejects an encounter', () => {
  const fight = (f: Files, id = 'sentry-post') => byId(f.encounters, id);

  it('that names an enemy or a sector that does not exist', () => {
    expect(() => load((f) => (fight(f).waves[0]!.enemies[0]!.enemyId = 'nope'))).toThrow(
      /sentry-post uses unknown enemy "nope"/,
    );
    expect(() => load((f) => fight(f).sectors.push('nope'))).toThrow(/unknown sector "nope"/);
  });

  it('that waits for something after its last wave', () => {
    expect(() => load((f) => (fight(f).waves[1]!.nextAfterMs = 100))).toThrow(/last wave/);
  });

  it('whose next wave would come at once', () => {
    expect(() => load((f) => (fight(f).waves[0]!.nextWhenLeft = 3))).toThrow(/would come at once/);
  });

  it('with more enemies in a wave than a room can hold', () => {
    const crowd = { enemyId: 'husk', count: 20 };
    expect(() => load((f) => fight(f).waves.unshift({ enemies: [crowd, crowd] }))).toThrow(
      /at most 32 enemies/,
    );
  });

  it('for a boss room with no boss in it', () => {
    expect(() =>
      load((f) => (fight(f, 'gatekeeper').waves[0]!.enemies[0]!.enemyId = 'husk')),
    ).toThrow(/no enemy of rank "boss"/);
  });

  it('that says it suits a sector that does not list it', () => {
    expect(() => load((f) => fight(f).sectors.push('deep-floor'))).toThrow(/does not list it/);
  });
});

describe('parseContent rejects a sector', () => {
  const first = (f: Files) => f.sectors[0]!;

  it('that names a room or a fight that does not exist', () => {
    expect(() => load((f) => first(f).rooms.push('nope'))).toThrow(/unknown room "nope"/);
    expect(() => load((f) => first(f).encounters.fight.push('nope'))).toThrow(
      /unknown encounter "nope"/,
    );
  });

  it('with no room for one of the kinds it needs', () => {
    const without = (id: string) => (f: Files) => {
      first(f).rooms = first(f).rooms.filter((name) => name !== id);
    };
    expect(() => load(without('bench-hall'))).toThrow(/needs at least 1 .* kind "bay"/);
    expect(() => load(without('wide-floor'))).toThrow(/needs at least 1 .* kind "boss"/);
    const oneFight = (f: Files) => {
      first(f).rooms = ['four-blocks', 'four-pillars', 'bench-hall', 'wide-floor'];
    };
    expect(() => load(oneFight)).toThrow(/needs at least 2 .* kind "fight"/);
  });

  it('that may have an elite room but has no fight for one', () => {
    const bad = (f: Files) => {
      first(f).encounters.elite = [];
      f.encounters = f.encounters.filter(({ id }) => !/elite-(husks|ram)\b/.test(id));
    };
    expect(() => load(bad)).toThrow(/no elite fight/);
    // With no chance of an elite room, it needs neither.
    expect(() => load((f) => (bad(f), (first(f).eliteChance = 0)))).not.toThrow();
  });

  it('that uses a fight for a kind of room it does not suit, or that does not name it back', () => {
    expect(() => load((f) => (first(f).bossEncounterId = 'elite-ram'))).toThrow(
      /does not list it|does not suit/,
    );
    expect(() => load((f) => first(f).encounters.fight.push('gatekeeper'))).toThrow(
      /does not suit/,
    );
    expect(() => load((f) => first(f).encounters.fight.push('warded-mines'))).toThrow(
      /does not say/,
    );
  });

  it('with a floor tint that is not #rrggbb', () => {
    expect(() => load((f) => (first(f).floorTint = 'black'))).toThrow(/#rrggbb/);
  });
});
