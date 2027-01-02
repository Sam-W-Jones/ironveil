import { describe, expect, it } from 'vitest';
import { bayModel } from '../../src/bay/bayInfo';
import { MAX_ROWS, partRows } from '../../src/bay/bayStats';
import { armDps } from '../../src/bay/gunDamage';
import { loadBuiltInContent, parseContent } from '../../src/data/content';
import builds from '../../src/data/builds.json';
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
import type { PartDef } from '../../src/data/schemas';
import { isVeilTouched } from '../../src/sim/build';
import { isMelee } from '../../src/sim/meleeStats';
import { NO_INPUT } from '../../src/sim/player';
import { openRefit } from '../../src/sim/refit';
import { dropPart } from '../../src/sim/salvage';
import { step } from '../../src/sim/world';
import { fitted, timeToKill, triggerHeld } from './shootingRange';

/** All the parts as data: what the checks refuse, what the bay says of each, and that each weapon works. */

const content = loadBuiltInContent();
/** The parts in parts.json: those made from modifiers are tested in mods.test.ts. */
const all = [...content.parts.values()].filter((part) => !part.base);
const idsOf = (slot: PartDef['slot']) => all.filter((p) => p.slot === slot).map(({ id }) => id);

describe('the parts', () => {
  it('are six cores, seven legs, seventeen arms, nine heads and ten backs, and the strange ones', () => {
    const counts = (['core', 'legs', 'arm', 'head', 'back'] as const).map(
      (slot) => idsOf(slot).filter((id) => !content.parts.get(id)!.strange).length,
    );
    expect(counts).toEqual([6, 7, 17, 9, 10]);
  });

  it('have every tier in every kind of slot, so a bay always has something to offer', () => {
    for (const slot of ['core', 'legs', 'arm', 'head', 'back'] as const) {
      const tiers = new Set(all.filter((part) => part.slot === slot).map(({ tier }) => tier));
      expect(tiers.size, slot).toBe(4);
    }
  });

  it('give each arm, each back and each head for a kind of arm a shape of its own, but for the Veil-touched, which borrow one', () => {
    const own = all.filter((part) => !isVeilTouched(part));
    const forms = own.flatMap((part) => ('form' in part.model ? [part.model.form] : []));
    expect(forms).toHaveLength(28);
    expect(new Set(forms).size).toBe(28);
  });

  it('describe themselves in a line short enough for the bay', () => {
    for (const { id, description } of all) {
      expect(description.length, id).toBeLessThanOrEqual(95);
      expect(description, id).toMatch(/^[A-Z].*\.$/);
    }
    expect(content.parts.get('spotter-drone')!.description).toContain('fire button does nothing');
  });
});

describe('the checks on load refuse', () => {
  type Loose = Record<string, unknown> & { id: string };
  /** Loads the shipped files with some keys of one part, or of the first sector's loot, changed. */
  const load = (partId: string | null, changes: Record<string, unknown>) => {
    const files = structuredClone({
      elites,
      ...{ patterns, enemies, room, parts, mods, builds },
      ...{ rooms, encounters, sectors, loot, threats, upgrades },
    });
    const defs = (partId === null ? files.loot : files.parts) as unknown as Loose[];
    const def = defs.find(({ id }) => partId === null || id === partId)!;
    Object.assign(def, changes);
    // As JSON would have it: a key set to undefined is not there.
    return parseContent(structuredClone(JSON.parse(JSON.stringify(files)) as typeof files));
  };

  it('nothing in the files as they are', () => {
    expect(() => load('autocannon', {})).not.toThrow();
  });

  const sweep = { radius: 50, arcDeg: 90, damage: 1, ms: 100 };
  const sound = { wave: 'sine', volume: 0.1, hz: 200, ms: 100, drop: 1, noise: 0 };
  const ready = { aheadMs: 100, sound };
  const pay = (changes: object) => ({ ...loot[0]!.enemy, ...changes });
  it.each<[string, string | null, Record<string, unknown>, RegExp]>([
    ['an arm that does nothing', 'autocannon', { patternId: undefined }, /patternId/],
    ['a gun with a blade', 'autocannon', { sweep }, /one of patternId, sweep, shield/],
    ['a blade that spins up', 'arc-blade', { spinUpMs: 100 }, /only a gun may have/],
    ['a gun that gives guard', 'autocannon', { guardWorth: 2 }, /only a melee arm gives guard/],
    ['a gun with two twists', 'rotary-cannon', { echoMs: 100 }, /at most one of/],
    ['a gun that never fires', 'autocannon', { fireRate: 0 }, /fireRate/],
    ['a missing pattern', 'missile-pod', { patternId: 'nope' }, /unknown pattern "nope"/],
    ['a drone that is heard coming ready', 'spotter-drone', { ready }, /never waited for/],
    ['an unknown behaviour', 'tracker', { behaviour: 'nope' }, /parts\.json/],
    ["another behaviour's number", 'tracker', { warnMs: 5 }, /warnMs/],
    ['legs with no dash at all', 'sprint-legs', { dash: { charges: 0 } }, /charges/],
    [
      'a gait there is no rule for',
      'quad-legs',
      { model: { frame: 'condor', gait: 'hop' } },
      /gait/,
    ],
    ['loot for no such sector', null, { id: 'nowhere' }, /no loot for sector "upper-yards"/],
    ['a chance above 1', null, { enemy: pay({ chance: 2 }) }, /chance/],
    [
      'odds that add up to nothing',
      null,
      { enemy: pay({ tiers: { civil: 0, military: 0, prototype: 0, veil: 0 } }) },
      /at least one tier/,
    ],
    ['odds that leave a tier out', null, { enemy: pay({ tiers: { civil: 1 } }) }, /military/],
  ])('%s', (_, partId, changes, message) => {
    expect(() => load(partId, changes)).toThrow(message);
  });

  it('a tier that pays parts there are none of', () => {
    const files = {
      patterns,
      enemies,
      elites,
      room,
      mods,
      builds,
      rooms,
      encounters,
      sectors,
      loot,
      threats,
      upgrades,
    };
    const noPrototypes = parts.map((part) => ({
      ...part,
      tier: part.tier === 'prototype' ? 'military' : part.tier,
    }));
    expect(() => parseContent({ ...files, parts: noPrototypes })).toThrow(
      /pays "prototype" parts, but there are none/,
    );
  });

  it('loot for a sector the run does not have', () => {
    const files = {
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
      threats,
      upgrades,
    };
    const more = [...loot, { ...loot[0]!, id: 'nowhere' }];
    expect(() => parseContent({ ...files, loot: more })).toThrow(/unknown sector "nowhere"/);
  });
});

describe("the bay's words", () => {
  const labels = (id: string): string[] =>
    partRows(content.parts.get(id)!, null, content).map(({ label }) => label);

  it('are sound for every part, against every other of its kind', () => {
    for (const shown of all) {
      for (const other of [null, ...all.filter(({ slot }) => slot === shown.slot)]) {
        const rows = partRows(shown, other, content);
        expect(rows.length, shown.id).toBeGreaterThanOrEqual(4);
        expect(rows.length, shown.id).toBeLessThanOrEqual(MAX_ROWS);
        expect(new Set(rows.map(({ label }) => label)).size).toBe(rows.length);
        for (const row of rows) {
          expect(JSON.stringify(row), shown.id).not.toMatch(/undefined|NaN|Infinity/);
          expect(row.text, `${shown.id} ${row.label}`).toMatch(/^\d+(\.\d)?$/);
          expect(row.label.length, row.label).toBeLessThanOrEqual(13);
          expect(row.share).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('are sound in the open bay too, totals and all', () => {
    for (const { id, slot } of all) {
      const world = fitted({});
      dropPart(world.floor, id, world.player, false, world.tuning.salvage);
      expect(openRefit(world)).toBe(true);
      step(world, NO_INPUT);
      const model = bayModel(world, world.content)!;
      expect(JSON.stringify(model), id).not.toMatch(/undefined|NaN/);
      expect(model.shown?.partId, id).toBe(id);
      const exposed = model.totals.some(({ id }) => id === 'exposure');
      expect(model.totals).toHaveLength(exposed ? 7 : 6);
      expect(exposed, id).toBe(isVeilTouched(content.parts.get(id)!));
      expect(slot).toBeTruthy();
    }
  });

  it('name what each part is for', () => {
    expect(labels('skirmish-core')).toContain('Cool wait, ms');
    expect(labels('null-core')).toContain('Heat a pip');
    expect(labels('sprint-legs')).toContain('Dashes');
    expect(labels('biped-legs')).not.toContain('Dashes');
    expect(labels('siege-legs')).toContain('Recharge, s');
    expect(labels('rotary-cannon')).toContain('Spin-up, s');
    expect(labels('charge-lance')).toContain('Every, s');
    expect(labels('echo-carbine')).toContain('Echo, s');
    expect(labels('missile-pod')).toContain('Homing, °/s');
    expect(labels('siege-mortar')).toContain('Blast, px');
    expect(labels('arc-blade')).toContain('Reach, px');
    expect(labels('spotter-drone')).toContain('Sight, px');
    expect(labels('bulwark-shield').slice(0, 3)).toEqual([
      'Shield arc, °',
      'Heat a bullet',
      'Pace, %',
    ]);
    expect(labels('tracker')).toContain('Homing, °/s');
    expect(labels('prospector').slice(0, 2)).toEqual(['Finds, ×', 'Tier odds, ×']);
    expect(labels('coolant-head')).toContain('Heat a kill');
    expect(labels('second-sight')).toContain('Path, s');
    expect(labels('laser-sight')).toContain('Sight, px');
    expect(labels('fire-director').slice(0, 2)).toEqual(['Homing, °/s', 'Mark, s']);
    expect(labels('pyrometer')).toContain('Hottest, ×');
    expect(labels('missile-rack').slice(0, 2)).toEqual(['Rounds', 'Reload, s']);
    expect(labels('capacitor-bank').slice(0, 2)).toEqual(['Gain, ×', 'Fills in, s']);
    expect(labels('drone-cradle')).toContain('Drones, %');
    expect(labels('vector-jets')).toContain('Extra dashes');
    expect(labels('razor-fins').slice(0, 2)).toEqual(['Reach, px', 'Damage']);
    expect(labels('aegis-projector').slice(0, 2)).toEqual(['Lasts, s', 'Recharge, s']);
    expect(labels('stillness').slice(0, 3)).toEqual(['Slows to, %', 'Lasts, s', 'Recharge, s']);
  });

  it('always tell the exposure of a part that has any, beside its weight where that is shown', () => {
    for (const part of all) {
      const rows = partRows(part, null, content);
      const at = rows.findIndex(({ label }) => label === 'Exposure');
      if (!isVeilTouched(part)) {
        expect(at, part.id).toBe(-1);
        continue;
      }
      expect(rows[at]?.text, part.id).toBe(String(part.exposure));
      const weight = rows.findIndex(({ label }) => label === 'Weight');
      if (weight >= 0) expect(at, part.id).toBe(weight + 1);
    }
    expect(labels('hollow-lance')).toContain('Weight');
    expect(labels('second-sight')).toContain('Weight');
  });

  it('compare only the numbers both parts have', () => {
    const [blade, cannon] = ['arc-blade', 'autocannon'].map((id) => content.parts.get(id)!);
    const rows = partRows(blade!, cannon!, content);
    expect(rows.find(({ label }) => label === 'Reach, px')).toMatchObject({
      ...{ text: '78', fittedShare: null, change: null, delta: '' },
    });
    expect(rows.find(({ label }) => label === 'Damage / s')).toMatchObject({
      ...{ text: '9.6', change: 'better', delta: '+1.6' },
    });
  });

  it('count blades, shells and their bursts in the damage a second', () => {
    const dps = (id: string): number => {
      const arm = content.parts.get(id)!;
      return arm.slot === 'arm' ? armDps(arm, content) : NaN;
    };
    expect(dps('rotary-cannon')).toBe(16);
    expect(dps('missile-pod')).toBeCloseTo(0.8 * 4 * 2);
    expect(dps('siege-mortar')).toBeCloseTo(0.6 * (4 + 8));
    expect(dps('arc-blade')).toBeCloseTo(1.6 * 6);
    expect(dps('spotter-drone')).toBe(5);
    // Each volley comes twice.
    expect(dps('echo-carbine')).toBe(2 * 5);
    expect(dps('bulwark-shield')).toBe(0);
  });

  it('do not call a load past the limit too much on steady legs', () => {
    const over = (legs: string): boolean => {
      const world = fitted({ legs, core: 'bastion-core', rightArm: 'siege-mortar' });
      dropPart(world.floor, 'scanner', world.player, false, world.tuning.salvage);
      openRefit(world);
      return bayModel(world, world.content)!.totals.find(({ id }) => id === 'load')!.over;
    };
    expect(over('biped-legs')).toBe(true);
    expect(over('quad-legs')).toBe(false);
  });
});

describe('every weapon', () => {
  const weapons = idsOf('arm').filter((id) => id !== 'bulwark-shield');

  it.each(weapons)('kills a Husk that fights back, in the sandbox: %s', (id) => {
    const world = fitted({ leftArm: id });
    world.invulnerable = true;
    world.tuning.enemies.count = 1;
    let seconds = 0;
    for (; seconds < 20 && world.tally.kills === 0; seconds += 1 / 60) {
      const { player, enemies: foes } = world;
      const husk = foes[0];
      if (!husk) {
        step(world, NO_INPUT);
        // It counts from when the Husk can be hurt.
        seconds = -1;
        continue;
      }
      const [dx, dy] = [husk.x - player.x, husk.y - player.y];
      const gap = Math.hypot(dx, dy);
      // Close enough for the shortest, and round what is in the way.
      const go = gap > 55 ? 1 : 0;
      const slide = Math.floor(seconds) % 4 === 3 ? 1 : 0;
      const input = {
        ...NO_INPUT,
        moveX: (go * dx) / gap + (slide * dy) / gap,
        moveY: (go * dy) / gap - (slide * dx) / gap,
        aimAt: { x: husk.x, y: husk.y },
        fire: triggerHeld(world),
      };
      step(world, input);
    }
    expect(world.tally.kills).toBe(1);
    expect(seconds).toBeLessThan(12);
  });

  it('takes a while for small targets and for a big one, heat and all, and none far less than the rest', () => {
    for (const id of weapons) {
      const arm = content.parts.get(id) as Extract<PartDef, { slot: 'arm' }>;
      const at = isMelee(arm) ? 60 : 80;
      const [small, big] = [timeToKill(id, 10, at, 3), timeToKill(id, 100, at)];
      expect(small, id).toBeGreaterThan(0.5);
      expect(small, id).toBeLessThan(4);
      expect(big, id).toBeGreaterThan(9);
      expect(big, id).toBeLessThan(40);
    }
  });
});
