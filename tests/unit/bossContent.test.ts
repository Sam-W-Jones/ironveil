import { describe, expect, it } from 'vitest';
import builds from '../../src/data/builds.json';
import { loadBuiltInContent, parseContent } from '../../src/data/content';
import elites from '../../src/data/elites.json';
import encounters from '../../src/data/encounters.json';
import enemies from '../../src/data/enemies.json';
import loot from '../../src/data/loot.json';
import mods from '../../src/data/mods.json';
import parts from '../../src/data/parts.json';
import patterns from '../../src/data/patterns.json';
import room from '../../src/data/room.json';
import rooms from '../../src/data/rooms.json';
import sectors from '../../src/data/sectors.json';
import threats from '../../src/data/threats.json';
import { upgradeFiles as upgrades } from '../../src/data/upgradeFiles';

/** What the data of the second bosses must get right (plan, Phase 10), and that it does. */

type Loose = Record<string, unknown>;
type Phase = Loose & { attacks: Loose[]; move: Loose; pair?: Loose };
type Foe = Phase & { phases: Phase[] };

/** Loads the shipped files with one enemy changed. */
function load(id: string, change: (foe: Foe) => void): void {
  const foes = structuredClone(enemies) as unknown as Foe[];
  change(foes.find((foe) => foe.id === id)!);
  const rest = {
    room,
    rooms,
    parts,
    mods,
    builds,
    sectors,
    loot,
    threats,
    upgrades,
    patterns,
    elites,
    encounters,
  };
  parseContent({ ...rest, enemies: foes });
}

describe('parseContent rejects an enemy', () => {
  it.each<[string, string, (foe: Foe) => void, RegExp]>([
    [
      'whose later charge locks for longer than it warns',
      'drover',
      (foe) => (foe.attacks[0]!.again = [{ windupMs: 300, lockMs: 400 }]),
      /each lockMs must be no longer than its windupMs/,
    ],
    [
      'whose later charge has no warning',
      'drover',
      (foe) => (foe.attacks[0]!.again = [{ windupMs: 0, lockMs: 0 }]),
      /enemies\.json/,
    ],
    [
      'that leaves an unknown trail',
      'drover',
      (foe) => (foe.attacks[0]!.trail = { patternId: 'none', everyPx: 50 }),
      /drover uses unknown pattern "none"/,
    ],
    [
      'whose trail would not lie still',
      'drover',
      (foe) => (foe.attacks[0]!.trail = { patternId: 'drover-fan', everyPx: 50 }),
      /must be one bullet that lies still/,
    ],
    [
      'whose charge ends in more than one volley',
      'drover',
      (foe) => (foe.attacks[0]!.burst = 'drover-fan'),
      /must be a single volley of bullets/,
    ],
    [
      'with a plate that turns at no rate',
      'turnstile',
      (foe) => (foe.move = { kind: 'stand' }),
      /needs a turnDegPerSec/,
    ],
    [
      'that turns back sooner than its sign is over',
      'turnstile',
      (foe) =>
        (foe.move = {
          kind: 'stand',
          turn: { degPerSec: 30, back: { everyMs: 500, signMs: 600 } },
        }),
      /signMs must be shorter than everyMs/,
    ],
    [
      'that sheds a plate it has not got',
      'gatekeeper',
      (foe) => (foe.phases[0]!.shedsPlate = true),
      /it has no plate/,
    ],
    [
      'that is a pair in only some of its phases',
      'twain',
      (foe) => delete foe.phases[1]!.pair,
      /a pair is one in every phase/,
    ],
    [
      'that is a pair and no boss',
      'husk',
      (foe) => (foe.pair = twain().pair),
      /only a boss is a pair/,
    ],
  ])('%s', (_, id, change, message) => {
    expect(() => load(id, change)).toThrow(message);
  });
});

const twain = (): Foe => enemies.find(({ id }) => id === 'twain') as unknown as Foe;

describe('the bosses of the game', () => {
  const content = loadBuiltInContent();

  it('are two to a sector, each with a room and a body of its own', () => {
    const last = content.sectors.map(({ bosses }) => bosses.map(({ encounterId }) => encounterId));
    expect(last).toEqual([
      ['gatekeeper', 'drover'],
      ['loom', 'turnstile'],
      ['paragon', 'twain'],
    ]);
    const homes = content.sectors.flatMap(({ bosses }) => bosses.map(({ roomId }) => roomId));
    expect(new Set(homes).size).toBe(6);
    for (const id of last.flat()) {
      const boss = content.enemies.get(id)!;
      expect([boss.rank, boss.phases.length]).toEqual(['boss', 2]);
      // What the codex says of it fits on its page, and is plain.
      expect(boss.description.length).toBeLessThan(100);
    }
  });

  it('are as big round as their models are made for', () => {
    const radius = (id: string): number => content.enemies.get(id)!.radius;
    expect(['drover', 'turnstile', 'twain'].map(radius)).toEqual([40, 48, 22]);
  });

  it('warn of everything they do, and stand open for two seconds after the Drover’s chain', () => {
    for (const id of ['drover', 'turnstile', 'twain']) {
      const boss = content.enemies.get(id)!;
      for (const { attacks, pair } of [boss, ...boss.phases]) {
        for (const attack of [...attacks, ...(pair?.attacks ?? [])]) {
          // A shell is marked where it will land for as long as it flies.
          const shells =
            attack.kind === 'fire' && content.patterns.get(attack.patternId)!.lob !== undefined;
          // Streams that go on after a gap keep to the lines they had.
          const goesOn = attack.kind === 'fire' && attack.patternId === 'turnstile-four';
          if (!shells && !goesOn) expect(attack.windupMs, id).toBeGreaterThanOrEqual(450);
          if (id === 'drover' && attack.kind === 'charge') {
            expect(attack.stunMs).toBe(2000);
            expect(attack.crash!.stunMs).toBe(2000);
          }
        }
      }
    }
    const turnstile = content.enemies.get('turnstile')!;
    const four = turnstile.phases[1]!.attacks.filter(
      (attack) => attack.kind === 'fire' && attack.patternId === 'turnstile-four',
    );
    expect(four[0]!.windupMs).toBeGreaterThanOrEqual(900);
  });
});
