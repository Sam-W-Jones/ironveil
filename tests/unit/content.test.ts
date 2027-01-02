import { describe, expect, it } from 'vitest';
import { ContentError, loadBuiltInContent, parseContent } from '../../src/data/content';
import builds from '../../src/data/builds.json';
import encounters from '../../src/data/encounters.json';
import elites from '../../src/data/elites.json';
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
import { MAX_PIERCE } from '../../src/sim/limits';

type Files = ReturnType<typeof files>;
// Fresh copies, so a test can break one file without touching the others.
// The run's own files are tested in runContent.test.ts.
const files = () =>
  structuredClone({
    patterns,
    enemies,
    elites,
    room,
    parts,
    mods,
    builds,
    rooms,
    encounters,
    sectors,
    loot,
    threats,
    upgrades,
  });
/** The def with this id in one of the files. */
const byId = <T extends { id: string }>(defs: T[], id: string): T => defs.find((d) => d.id === id)!;
const pattern = (f: Files, id: string) => byId(f.patterns, id);
const t = room.wallThickness;
const block = room.cover[0]!;

describe('built-in content', () => {
  it('loads and passes every check', () => {
    const content = loadBuiltInContent();
    expect(content.patterns.has('husk-ring')).toBe(true);
    expect([...content.enemies.keys()]).toEqual([
      'husk',
      'gnat',
      'ram',
      'sentry',
      'lancer',
      'mortar',
      'bulwark',
      'minelayer',
      'warden',
      'gatekeeper',
      'loom',
      'paragon',
      ...['drover', 'turnstile', 'twain'],
    ]);
    expect([...content.elites.keys()]).toEqual(['plated', 'overcharged', 'swift', 'volatile']);
    // The parts made from modifiers follow, in the order of mods.json. The
    // strange ones are among these, and are listed nowhere: see every-upgrade.test.ts.
    const plain = [...content.parts.values()].filter(({ base, strange }) => !base && !strange);
    expect(plain.map(({ id }) => id)).toEqual([
      ...['fission-core', 'overclocked-core', 'cold-core', 'bastion-core', 'skirmish-core'],
      'null-core',
      ...['biped-legs', 'hover-legs', 'siege-legs', 'sprint-legs', 'quad-legs', 'crawler-legs'],
      'slip-legs',
      ...['autocannon', 'scattergun', 'beam-cutter', 'charge-lance', 'rotary-cannon'],
      ...['missile-pod', 'siege-mortar', 'arc-blade'],
      ...['wrecking-ball', 'rip-saw', 'pile-driver', 'grapple', 'shock-maul'],
      ...['bulwark-shield', 'spotter-drone'],
      ...['echo-carbine', 'hollow-lance'],
      ...['scanner', 'tracker', 'prospector', 'coolant-head'],
      ...['laser-sight', 'fire-director', 'near-sight', 'pyrometer', 'second-sight'],
      ...['pulse', 'vector-jets', 'razor-fins', 'rush-pack', 'aegis-projector'],
      ...['missile-rack', 'capacitor-bank', 'cross-feed', 'drone-cradle', 'stillness'],
    ]);
    // The last is what the boss that is a mech wears: no run starts in it.
    expect([...content.builds.keys()]).toEqual(['start', 'light', 'heavy', 'paragon']);
    expect(content.room.width).toBe(1280);
  });

  it('fills in defaults', () => {
    const ring = loadBuiltInContent().patterns.get('husk-ring')!;
    expect(ring.damage).toBe(1);
    expect(ring.kind).toBe('normal');
    expect(ring.spinDegPerSec).toBe(0);
  });

  it('gives an enemy with no contact damage 1', () => {
    const plain = files();
    delete (plain.enemies[0] as { contactDamage?: number }).contactDamage;
    expect(parseContent(plain).enemies.get('husk')!.contactDamage).toBe(1);
  });
});

describe('parseContent rejects', () => {
  it('an unknown key, such as a typo', () => {
    const bad = files();
    Object.assign(bad.patterns[0]!, { sped: 700 });
    expect(() => parseContent(bad)).toThrow(/patterns\.json/);
  });

  it('a missing field', () => {
    const bad = files();
    delete (bad.enemies[0] as Partial<(typeof bad.enemies)[0]>).health;
    expect(() => parseContent(bad)).toThrow(/enemies\.json/);
  });

  it('phantom bullets, which only exposure brings', () => {
    const bad = files();
    Object.assign(pattern(bad, 'husk-ring'), { kind: 'phantom' });
    expect(() => parseContent(bad)).toThrow(ContentError);
  });

  it('several bullets per volley with no spread', () => {
    const bad = files();
    pattern(bad, 'husk-ring').spreadDeg = 0;
    expect(() => parseContent(bad)).toThrow(/spread/);
  });

  it('several volleys with no interval', () => {
    const bad = files();
    pattern(bad, 'husk-burst').volleyIntervalMs = 0;
    expect(() => parseContent(bad)).toThrow(/interval/);
  });

  it('a duplicate id', () => {
    const bad = files();
    pattern(bad, 'husk-burst').id = 'autocannon';
    expect(() => parseContent(bad)).toThrow(/used twice/);
  });

  it('an arm that fires an unknown pattern', () => {
    const bad = files();
    Object.assign(byId(bad.parts, 'scattergun'), { patternId: 'nope' });
    expect(() => parseContent(bad)).toThrow(/scattergun uses unknown pattern "nope"/);
  });

  it('a veil-tier part with no exposure, and any other part with some', () => {
    const wrong: [string, object][] = [
      ['autocannon', { tier: 'veil' }],
      ['autocannon', { exposure: 1 }],
      ['null-core', { exposure: 0 }],
      ['null-core', { tier: 'prototype' }],
    ];
    for (const [id, changes] of wrong) {
      const bad = files();
      Object.assign(byId(bad.parts, id), changes);
      expect(() => parseContent(bad), id).toThrow(/adds exposure if it is of the veil tier/);
    }
    // Without the upgrades, as no part of the Veil's may have any.
    const fine = { ...files(), upgrades: [] };
    Object.assign(byId(fine.parts, 'autocannon'), { tier: 'veil', exposure: 1 });
    expect(() => parseContent(fine)).not.toThrow();
  });

  it('an exposure that is not a whole number from 0 to 4', () => {
    for (const exposure of [-1, 1.5, 5]) {
      const bad = files();
      Object.assign(byId(bad.parts, 'null-core'), { exposure });
      expect(() => parseContent(bad), String(exposure)).toThrow(/exposure/);
    }
  });

  it('a core with no armour pips', () => {
    const bad = files();
    Object.assign(byId(bad.parts, 'fission-core'), { pips: 0 });
    expect(() => parseContent(bad)).toThrow(/parts.json/);
  });

  it('a build with a part in the wrong slot', () => {
    const bad = files();
    Object.assign(bad.builds[0]!.slots, { rightArm: 'biped-legs' });
    expect(() => parseContent(bad)).toThrow(/start.rightArm takes a part of kind "arm"/);
  });

  it('a build with an unknown part', () => {
    const bad = files();
    Object.assign(bad.builds[0]!.slots, { head: 'nope' });
    expect(() => parseContent(bad)).toThrow(/not "nope"/);
  });

  it.each(['core', 'legs'])('a build with no %s', (slot) => {
    const bad = files();
    Object.assign(bad.builds[0]!.slots, { [slot]: null });
    expect(() => parseContent(bad)).toThrow(/builds.json/);
  });

  it('a build that draws more power than its core supplies', () => {
    const bad = files();
    Object.assign(byId(bad.parts, 'autocannon'), { powerDraw: 20 });
    expect(() => parseContent(bad)).toThrow(/start draws 22 power, but its core supplies 14/);
  });

  it('a pattern that pierces more enemies than a bullet can remember', () => {
    const bad = files();
    Object.assign(byId(bad.patterns, 'beam-cutter'), { pierce: MAX_PIERCE + 1 });
    expect(() => parseContent(bad)).toThrow(/patterns.json/);
  });

  it.each([
    ['an unknown burst', { burst: 'nope' }, /husk-ring bursts into unknown pattern "nope"/],
    ['a burst of several volleys', { burst: 'husk-burst' }, /must be a single volley/],
    ['a burst that never ends', { burst: 'husk-ring' }, /at most 2 bursts/],
  ])('%s', (_, changes, message) => {
    const bad = files();
    Object.assign(pattern(bad, 'husk-ring'), changes);
    expect(() => parseContent(bad)).toThrow(message);
  });

  it('three bursts one after another, and accepts two', () => {
    const chain = files();
    Object.assign(pattern(chain, 'autocannon'), { burst: 'beam-cutter' });
    Object.assign(pattern(chain, 'beam-cutter'), { burst: 'missile-pod' });
    expect(() => parseContent(chain)).not.toThrow();
    Object.assign(pattern(chain, 'missile-pod'), { burst: 'husk-ring' });
    expect(() => parseContent(chain)).toThrow(/autocannon > beam-cutter > missile-pod > husk-ring/);
  });

  it('a range of 0', () => {
    const bad = files();
    Object.assign(byId(bad.patterns, 'scattergun'), { range: 0 });
    expect(() => parseContent(bad)).toThrow(/patterns.json/);
  });

  it('an arm that charges while the trigger is held: nothing waits for it to be let go', () => {
    const bad = files();
    const charge = { fullMs: 1000, minMs: 150, fullDamage: 14 };
    Object.assign(byId(bad.parts, 'charge-lance'), { charge });
    expect(() => parseContent(bad)).toThrow(/parts.json/);
  });

  it('a beam that a bullet or an enemy bursts into, or that does what only a bullet can', () => {
    const ray = { ms: 100, fadeMs: 100 };
    const burst = files();
    Object.assign(pattern(burst, 'autocannon'), { burst: 'rail-beam' });
    expect(() => parseContent(burst)).toThrow(/a beam/);
    for (const fields of [
      { pierce: 2 },
      { homing: 90 },
      { hollow: true },
      { burst: 'thunder-ring' },
    ]) {
      const bad = files();
      Object.assign(byId(bad.patterns, 'rail-beam'), fields);
      expect(() => parseContent(bad), JSON.stringify(fields)).toThrow(/patterns.json/);
    }
    const theirs = files();
    Object.assign(byId(theirs.patterns, 'husk-ring'), { ray });
    expect(() => parseContent(theirs)).toThrow(/husk-ring/);
  });

  it('a negative heat load', () => {
    const bad = files();
    Object.assign(byId(bad.parts, 'biped-legs'), { heatLoad: -5 });
    expect(() => parseContent(bad)).toThrow(/parts.json/);
  });

  it('no starting build', () => {
    const bad = files();
    bad.builds[0]!.id = 'other';
    expect(() => parseContent(bad)).toThrow(/starts with a "start" build/);
  });

  it('an enemy that uses an unknown pattern', () => {
    const bad = files();
    Object.assign(bad.enemies[0]!.attacks[0]!, { patternId: 'nope' });
    expect(() => parseContent(bad)).toThrow(/unknown pattern "nope"/);
  });

  it.each([
    ['left', { x: t - 1 }],
    ['top', { y: t - 1 }],
    ['right', { x: room.width - t - block.w + 1 }],
    ['bottom', { y: room.height - t - block.h + 1 }],
  ])('cover that pokes into the %s wall', (_, patch) => {
    const bad = files();
    Object.assign(bad.room.cover[0]!, patch);
    expect(() => parseContent(bad)).toThrow(/inside the walls/);
  });

  it.each([
    ['height', { h: 8 }],
    ['width', { w: 8 }],
  ])('cover whose %s is thinner than a fast bullet moves in one step', (_, patch) => {
    const bad = files();
    Object.assign(bad.room.cover[0]!, patch);
    expect(() => parseContent(bad)).toThrow(/at least 16 px/);
  });

  it('walls thinner than 16 px', () => {
    const bad = files();
    bad.room.wallThickness = 8;
    expect(() => parseContent(bad)).toThrow(/wallThickness/);
  });

  it.each([
    ['inside a wall', { x: t / 2, y: 300 }],
    ['outside the room', { x: 640, y: room.height + 50 }],
    ['inside cover', { x: block.x + 10, y: block.y + 10 }],
  ])('a player start %s', (_, start) => {
    const bad = files();
    bad.room.playerStart = start;
    expect(() => parseContent(bad)).toThrow(/player must start on the floor/);
  });

  it('walls that leave no floor', () => {
    const bad = files();
    Object.assign(bad.room, { width: 40, cover: [] });
    expect(() => parseContent(bad)).toThrow(/no floor/);
  });
});

describe('parseContent accepts', () => {
  it.each([
    ['left', { x: t }],
    ['top', { y: t }],
    ['right', { x: room.width - t - block.w }],
    ['bottom', { y: room.height - t - block.h }],
  ])('cover touching the %s wall', (_, patch) => {
    const ok = files();
    Object.assign(ok.room.cover[0]!, patch);
    expect(() => parseContent(ok)).not.toThrow();
  });
});
