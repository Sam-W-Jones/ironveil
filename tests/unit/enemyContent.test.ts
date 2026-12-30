import { describe, expect, it } from 'vitest';
import builds from '../../src/data/builds.json';
import { loadBuiltInContent, parseContent } from '../../src/data/content';
import elites from '../../src/data/elites.json';
import encounters from '../../src/data/encounters.json';
import enemies from '../../src/data/enemies.json';
import loot from '../../src/data/loot.json';
import threats from '../../src/data/threats.json';
import { upgradeFiles as upgrades } from '../../src/data/upgradeFiles';
import mods from '../../src/data/mods.json';
import parts from '../../src/data/parts.json';
import patterns from '../../src/data/patterns.json';
import room from '../../src/data/room.json';
import rooms from '../../src/data/rooms.json';
import sectors from '../../src/data/sectors.json';
import { kindsOf } from '../../src/data/schemas';

/** What the files of enemies, traits and encounters must get right, and that they do. */

/** Loose, so a test can put anything in. */
type Loose = Record<string, unknown>;
interface Files {
  patterns: Loose[];
  enemies: (Loose & { attacks: Loose[]; phases?: (Loose & { attacks: Loose[] })[] })[];
  elites: Loose[];
  encounters: (Loose & { waves: { enemies: Loose[] }[] })[];
}

const find = <T extends Loose>(defs: T[], id: string): T => defs.find((def) => def.id === id)!;

/** Loads the shipped files with one change. */
function load(change: (files: Files) => void) {
  const files = structuredClone({ patterns, enemies, elites, encounters }) as unknown as Files;
  change(files);
  return parseContent({
    room,
    rooms,
    parts,
    mods,
    builds,
    sectors,
    loot,
    threats,
    upgrades,
    ...files,
  });
}

describe('parseContent rejects an enemy', () => {
  const enemy = (f: Files, id: string) => find(f.enemies, id);
  const attack = (f: Files, id: string, k = 0) => enemy(f, id).attacks[k]!;

  it.each<[string, (f: Files) => void, RegExp]>([
    [
      'that moves in a way there is none of',
      (f) => (enemy(f, 'husk').move = { kind: 'hop' }),
      /enemies\.json/,
    ],
    [
      "with another way of moving's numbers",
      (f) => (enemy(f, 'husk').move = { kind: 'stand', range: 40 }),
      /enemies\.json/,
    ],
    ['with no attacks', (f) => (enemy(f, 'husk').attacks = []), /enemies\.json/],
    [
      'whose aim locks for longer than it warns',
      (f) => (attack(f, 'lancer').lockMs = 1200),
      /no longer than windupMs/,
    ],
    [
      'that charges with no warning',
      (f) => Object.assign(attack(f, 'ram'), { windupMs: 0, lockMs: 0 }),
      /need a windup, so you can see them coming/,
    ],
    [
      'that shows a line for no time',
      (f) => Object.assign(attack(f, 'lancer'), { windupMs: 0, lockMs: 0 }),
      /need a windup/,
    ],
    [
      'whose attack can never be in range',
      (f) => Object.assign(attack(f, 'husk'), { minRange: 300, maxRange: 200 }),
      /must be more than minRange/,
    ],
    [
      'that calls in an unknown one',
      (f) => (enemy(f, 'loom').phases![0]!.attacks[0]!.enemyId = 'nope'),
      /loom calls in unknown enemy "nope"/,
    ],
    [
      'that calls in a boss',
      (f) => (enemy(f, 'loom').phases![0]!.attacks[0]!.enemyId = 'paragon'),
      /calls in "paragon", which must be a common enemy/,
    ],
    [
      'whose later phase uses an unknown pattern',
      (f) => (enemy(f, 'gatekeeper').phases![1]!.attacks[0]!.patternId = 'nope'),
      /gatekeeper uses unknown pattern "nope"/,
    ],
    [
      'with phases out of order',
      (f) => (enemy(f, 'loom').phases![1]!.belowHealth = 0.9),
      /must be lower than the phase before/,
    ],
    [
      'with phases when it is no boss',
      (f) => (enemy(f, 'husk').phases = enemy(f, 'loom').phases!),
      /only a boss has phases/,
    ],
    ['that escorts on foot', (f) => (enemy(f, 'warden').flies = false), /an escort must fly/],
    [
      'drawn as a machine there is none of',
      (f) => (enemy(f, 'husk').model = { machine: 'nope' }),
      /enemies\.json/,
    ],
    [
      'drawn as a mech wearing an unknown build',
      (f) => (enemy(f, 'paragon').model = { mech: 'nope' }),
      /paragon is drawn as unknown build "nope"/,
    ],
  ])('%s', (_, change, message) => {
    expect(() => load(change)).toThrow(message);
  });
});

describe('parseContent rejects a trait', () => {
  it.each<[string, (f: Files) => void, RegExp]>([
    [
      'that makes nothing harder',
      (f) => f.elites.push({ id: 'dull', name: 'Dull', speedScale: 0.5, sign: 'streaks' }),
      /must make an enemy harder/,
    ],
    [
      'without a sign to know it by',
      (f) => f.elites.push({ id: 'plain', name: 'Plain', speedScale: 2 }),
      /sign/,
    ],
    ['with a sign that nothing draws', (f) => (find(f.elites, 'swift').sign = 'halo'), /sign/],
    [
      'that dies in an unknown pattern',
      (f) => (find(f.elites, 'volatile').burst = 'nope'),
      /volatile uses unknown pattern "nope"/,
    ],
    [
      'that dies in more than one volley',
      (f) => (find(f.elites, 'volatile').burst = 'husk-burst'),
      /must be a single volley/,
    ],
    ["called 'any'", (f) => (find(f.elites, 'swift').id = 'any'), /"any" means one at random/],
  ])('%s', (_, change, message) => {
    expect(() => load(change)).toThrow(message);
  });
});

describe('parseContent rejects an encounter', () => {
  const first = (f: Files, id: string) => find(f.encounters, id).waves[0]!.enemies;

  it.each<[string, (f: Files) => void, RegExp]>([
    [
      'that mixes more than three kinds',
      (f) =>
        first(f, 'mined-floor').push(
          { enemyId: 'gnat', count: 1 },
          { enemyId: 'mortar', count: 1 },
        ),
      /mined-floor, wave 1 may mix more than 3 kinds/,
    ],
    [
      'with an unknown trait',
      (f) => (first(f, 'elite-ram')[0]!.elite = 'nope'),
      /elite-ram uses unknown trait "nope"/,
    ],
    [
      'with a trait that changes nothing about its enemy',
      (f) => (first(f, 'sentry-post')[0]!.elite = 'swift'),
      /makes "sentry" swift, which changes nothing about it/,
    ],
    [
      'that makes an elite of a boss',
      (f) => (first(f, 'loom')[0]!.elite = 'any'),
      /makes an elite of "loom", a boss/,
    ],
    [
      'for an elite room, with no elite in it',
      (f) => first(f, 'elite-ram').forEach((some) => delete some.elite),
      /elite-ram is an elite fight with no elite/,
    ],
  ])('%s', (_, change, message) => {
    expect(() => load(change)).toThrow(message);
  });
});

describe('parseContent rejects a pattern', () => {
  it('with a gap wider than its wall, or a wall that spreads', () => {
    const wall = (f: Files) => find(f.patterns, 'gate-wall');
    expect(() => load((f) => (wall(f).wall = { width: 100, gap: 120 }))).toThrow(/patterns\.json/);
    expect(() => load((f) => (wall(f).spreadDeg = 40))).toThrow(/patterns\.json/);
  });
});

describe('the shipped enemies', () => {
  const content = loadBuiltInContent();
  const kindsIn = (sector: string): Set<string> =>
    new Set(
      [...content.encounters.values()]
        .filter(({ sectors: own, kinds }) => own.includes(sector) && !kinds.includes('boss'))
        .flatMap(({ waves }) => waves.flatMap((wave) => wave.enemies.flatMap(kindsOf))),
    );

  it('come in the sectors the plan gives them', () => {
    const early = ['husk', 'gnat', 'ram', 'sentry'];
    const middle = [...early, 'lancer', 'mortar', 'minelayer', 'bulwark'];
    expect(kindsIn('upper-yards')).toEqual(new Set(early));
    expect(kindsIn('middle-halls')).toEqual(new Set(middle));
    expect(kindsIn('deep-floor')).toEqual(new Set([...middle, 'warden']));
  });

  it('come with eleven or twelve fights, three elite ones, and one boss a sector', () => {
    for (const { encounters: own, bosses } of content.sectors) {
      expect(own.fight.length).toBeGreaterThanOrEqual(11);
      expect(own.fight.length).toBeLessThanOrEqual(12);
      expect(own.elite.length).toBe(3);
      for (const { encounterId } of bosses) {
        const [first] = content.encounters.get(encounterId)!.waves[0].enemies;
        expect(content.enemies.get(first.enemyId)?.rank).toBe('boss');
      }
      for (const id of own.elite) {
        const waves = content.encounters.get(id)!.waves.flatMap((wave) => wave.enemies);
        const count = waves.reduce((n, some) => n + (some.elite ? some.count : 0), 0);
        expect(count, id).toBe(2);
      }
    }
  });

  it('never put two Bulwarks and a Warden in one wave, a wall you could not get round', () => {
    for (const { id, waves } of content.encounters.values()) {
      for (const wave of waves) {
        const of = (kind: string): number =>
          wave.enemies.reduce(
            (n, some) => n + (kindsOf(some).includes(kind) ? (some.upTo ?? some.count) : 0),
            0,
          );
        expect(of('warden') > 0 && of('bulwark') > 1, id).toBe(false);
      }
    }
  });

  it('fire at 90 to 260 px/s, but for shots that show a line first, and mines', () => {
    for (const def of content.enemies.values()) {
      for (const attack of [def, ...def.phases].flatMap(({ attacks }) => attacks)) {
        if (attack.kind !== 'fire' || attack.warning === 'line') continue;
        const { speed, lob, id } = content.patterns.get(attack.patternId)!;
        if (lob || speed === 0) continue;
        expect(speed, id).toBeGreaterThanOrEqual(90);
        expect(speed, id).toBeLessThanOrEqual(260);
      }
    }
  });

  it('leave the sandbox to the Husk', () => {
    const kept = [...content.enemies.values()].filter(({ sandbox }) => sandbox);
    expect(kept.map(({ id }) => id)).toEqual(['husk']);
  });
});
