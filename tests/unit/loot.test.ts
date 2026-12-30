import { describe, expect, it } from 'vitest';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import { LOOT_SOURCES, type LootOdds, type LootTiers, type Tier } from '../../src/data/schemas';
import { createEnemy } from '../../src/sim/enemies';
import { lootOf, pays, pickPart, type PickRules } from '../../src/sim/loot';
import { Rng } from '../../src/sim/rng';
import { dropBossParts } from '../../src/sim/run';
import { pickWeighted } from '../../src/sim/weighted';
import { statsOf, type World } from '../../src/sim/world';
import { goTo, makeRun, press, roomOf, setLoot, startFight, win } from './runWorlds';

const content = loadBuiltInContent();
const NO_LUCK: PickRules = { luck: null, around: new Set(), repeatShare: 0.5 };
const TIERS: readonly Tier[] = ['civil', 'military', 'prototype', 'veil'];
const tierOf = (id: string): Tier => content.parts.get(id)!.tier;
const kindOf = (id: string): string => content.parts.get(id)!.slot;

/** How often each part comes up in this many picks. */
function picks(odds: LootTiers, rules: PickRules, count = 6000, from: Content = content) {
  const rng = new Rng(11);
  const found = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const id = pickPart(from, odds, rng, rules)!;
    found.set(id, (found.get(id) ?? 0) + 1 / count);
  }
  return found;
}

/** The share of the picks each tier has. */
function tierShares(found: ReadonlyMap<string, number>): Record<Tier, number> {
  const shares = { civil: 0, military: 0, prototype: 0, veil: 0 };
  for (const [id, share] of found) shares[tierOf(id)] += share;
  return shares;
}

const evenOdds: LootOdds = { chance: 1, tiers: { civil: 1, military: 1, prototype: 1, veil: 1 } };

describe('a strange part', () => {
  it('comes up as often as its share says against the others of its tier, and moves no other draw', () => {
    const odd = loadBuiltInContent();
    for (const part of odd.parts.values()) delete part.strange;
    const veil: LootTiers = { tiers: { civil: 0, military: 0, prototype: 0, veil: 1 } };
    const before = picks(veil, { ...NO_LUCK, strangeShare: 0.25 }, 6000, odd);
    // None is strange, so the share changes nothing.
    expect(before).toEqual(picks(veil, NO_LUCK, 6000, odd));
    odd.parts.get('null-core')!.strange = true;
    const found = picks(veil, { ...NO_LUCK, strangeShare: 0.25 }, 6000, odd);
    expect(found.get('null-core')! / found.get('slip-legs')!).toBeCloseTo(0.25, 1);
  });
});

describe('pickWeighted', () => {
  it('picks each place as often as its weight says, and a 0 never', () => {
    const rng = new Rng(3);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 20_000; i++) counts[pickWeighted(rng, [1, 0, 6, 3])]! += 1 / 20_000;
    expect(counts[1]).toBe(0);
    [0.1, 0, 0.6, 0.3].forEach((share, i) =>
      expect(Math.abs(counts[i]! - share)).toBeLessThan(0.015),
    );
  });

  it('draws once, whatever the weights, and finds nothing where there is nothing', () => {
    for (const weights of [[], [0, 0], [0, 5, 0], [1, 2, 3]]) {
      const rng = new Rng(8);
      const picked = pickWeighted(rng, weights);
      const twin = new Rng(8);
      twin.next();
      expect(rng.state).toBe(twin.state);
      if (weights.every((weight) => weight === 0)) expect(picked).toBe(-1);
      else expect(weights[picked]).toBeGreaterThan(0);
    }
  });
});

describe('the shipped loot', () => {
  it('gets better as the run goes down, for every source', () => {
    /** The average rank of a source's tier, from 0 for civil to 3. */
    const rank = ({ tiers }: LootTiers): number => {
      const total = TIERS.reduce((sum, tier) => sum + tiers[tier], 0);
      return TIERS.reduce((sum, tier, i) => sum + (i * tiers[tier]) / total, 0);
    };
    const tables = content.sectors.map(({ id }) => content.loot.get(id)!);
    expect(tables).toHaveLength(3);
    for (const source of LOOT_SOURCES) {
      const ranks = tables.map((table) => rank(table[source]));
      expect(ranks, source).toEqual([...ranks].sort((a, b) => a - b));
      expect(new Set(ranks).size, source).toBe(3);
    }
    // The first sector's ordinary parts are mostly civil, and the last's mostly military.
    expect(tables[0]!.enemy.tiers.civil).toBeGreaterThan(50);
    expect(tables[2]!.enemy.tiers.military).toBeGreaterThan(50);
    for (const { elite, boss } of tables) {
      expect([elite.tiers.civil, boss.tiers.civil]).toEqual([0, 0]);
      expect(boss.first).toBe('prototype');
    }
  });

  it("has Veil-touched parts only from elites, bosses and the last sector's stands", () => {
    const paying = content.sectors.flatMap(({ id }) =>
      LOOT_SOURCES.filter((source) => content.loot.get(id)![source].tiers.veil > 0).map(
        (source) => `${id} ${source}`,
      ),
    );
    expect(paying.sort()).toEqual([
      ...['deep-floor bay', 'deep-floor boss', 'deep-floor elite'],
      ...['middle-halls boss', 'middle-halls elite', 'upper-yards boss', 'upper-yards elite'],
    ]);
  });
});

describe('picking a part', () => {
  it('follows the odds of each tier, for every source and sector', () => {
    for (const [sector, table] of content.loot) {
      for (const source of LOOT_SOURCES) {
        const odds = table[source];
        const total = TIERS.reduce((sum, tier) => sum + odds.tiers[tier], 0);
        const shares = tierShares(picks(odds, NO_LUCK, 3000));
        for (const tier of TIERS) {
          const off = Math.abs(shares[tier] - odds.tiers[tier] / total);
          expect(off, `${sector} ${source} ${tier}`).toBeLessThan(0.035);
        }
      }
    }
  });

  it('gives every part of a tier the same chance, and one that is around half of it', () => {
    const around = new Set(['autocannon', 'pulse']);
    const found = picks(evenOdds, { ...NO_LUCK, around }, 30_000);
    // A part with a modifier is never picked: the draw for it comes after.
    expect(found.size).toBe([...content.parts.values()].filter((part) => !part.base).length);
    const others = [...found].filter(([id]) => tierOf(id) === 'military' && !around.has(id));
    const usual = others.reduce((sum, [, share]) => sum + share, 0) / others.length;
    for (const id of around) {
      expect(Math.abs(found.get(id)! / usual - 0.5), id).toBeLessThan(0.08);
    }
    for (const [id, share] of others) {
      expect(share / usual, id).toBeGreaterThan(0.8);
      expect(share / usual, id).toBeLessThan(1.2);
    }
  });

  it('scales the odds of each tier against the one below with a prospector', () => {
    const luck = { dropScale: 1, tierScale: 2 };
    const shares = tierShares(picks(evenOdds, { ...NO_LUCK, luck }));
    // 1 to 2 to 4 to 8.
    expect(shares.civil).toBeCloseTo(1 / 15, 1);
    expect(shares.military).toBeCloseTo(2 / 15, 1);
    expect(shares.prototype).toBeCloseTo(4 / 15, 1);
    expect(shares.veil).toBeCloseTo(8 / 15, 1);
    // What a source never pays, no luck brings.
    const elite = content.loot.get('upper-yards')!.elite;
    expect(tierShares(picks(elite, { ...NO_LUCK, luck })).civil).toBe(0);
  });

  it('passes over a tier where nothing suits, and finds nothing where nothing does', () => {
    const suits = ({ id }: { id: string }) => id === 'biped-legs';
    const onlyCivil = picks(evenOdds, { ...NO_LUCK, suits }, 50);
    expect([...onlyCivil.keys()]).toEqual(['biped-legs']);
    expect(pickPart(content, evenOdds, new Rng(1), { ...NO_LUCK, suits: () => false })).toBeNull();
    // With repeats turned off, the only one there is comes up all the same.
    const again = { ...NO_LUCK, suits, around: new Set(['biped-legs']), repeatShare: 0 };
    expect(pickPart(content, evenOdds, new Rng(1), again)).toBe('biped-legs');
  });

  it('draws twice, whatever comes of it', () => {
    for (const suits of [() => true, () => false]) {
      const rng = new Rng(6);
      pickPart(content, evenOdds, rng, { ...NO_LUCK, suits });
      const twin = new Rng(6);
      twin.next();
      twin.next();
      expect(rng.state).toBe(twin.state);
    }
  });

  it('pays as often as its chance says, times the luck', () => {
    const odds = { ...evenOdds, chance: 0.2 };
    const rate = (dropScale: number): number => {
      const rng = new Rng(2);
      let paid = 0;
      for (let i = 0; i < 10_000; i++) if (pays(odds, { dropScale, tierScale: 1 }, rng)) paid += 1;
      return paid / 10_000;
    };
    expect(Math.abs(rate(1) - 0.2)).toBeLessThan(0.015);
    expect(Math.abs(rate(1.5) - 0.3)).toBeLessThan(0.015);
    expect(rate(10)).toBe(1);
  });
});

/** The parts lying in the room, by id. */
const lying = (world: World): string[] => world.floor.items.map(({ partId }) => partId);

describe('loot in a run', () => {
  it('comes from an elite room as two parts at military or better, for certain', () => {
    let rooms = 0;
    for (let seed = 1; rooms < 12; seed++) {
      const { world, run } = makeRun(seed);
      const elite = roomOf(run, 'elite');
      if (elite === undefined) continue;
      rooms += 1;
      goTo(world, elite);
      win(world);
      expect(lying(world), `seed ${seed}`).toHaveLength(2);
      for (const id of lying(world)) expect(tierOf(id), `seed ${seed}`).not.toBe('civil');
    }
  });

  it('comes from an elite you kill by the odds of elites', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'fight')!);
    setLoot(world, 0);
    lootOf(world, run).elite.chance = 1;
    startFight(world);
    world.enemies.length = 0;
    const heavy = createEnemy(900, content.enemies.get('husk')!, { x: 300, y: 300 }, 0, world.rng, {
      traits: [content.elites.get('plated')!],
    });
    const husk = createEnemy(901, content.enemies.get('husk')!, { x: 700, y: 500 }, 0, world.rng);
    for (const enemy of [heavy, husk]) enemy.harm = 1000;
    world.enemies.push(heavy, husk);
    press(world);
    expect(world.floor.items[0]).toMatchObject({ x: 300, y: 300 });
    expect(tierOf(lying(world)[0]!)).not.toBe('civil');
  });

  it('comes from a boss as different parts, the first of them a prototype', () => {
    const seconds = new Set<Tier>();
    for (let seed = 1; seed <= 40; seed++) {
      const { world, run } = makeRun(seed);
      const boss = createEnemy(
        900,
        content.enemies.get('gatekeeper')!,
        { x: 500, y: 300 },
        0,
        new Rng(1),
      );
      dropBossParts(world, run, boss, statsOf(world));
      const parts = lying(world);
      expect(new Set(parts).size).toBe(world.tuning.run.bossDrops);
      expect(tierOf(parts[0]!)).toBe('prototype');
      seconds.add(tierOf(parts[1]!));
    }
    expect([...seconds].sort()).toEqual(['military', 'prototype', 'veil']);
  });

  it('is three offers in a bay, for three different slots and none you have fitted', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const { world, run } = makeRun(seed);
      goTo(world, roomOf(run, 'bay')!);
      const { offers } = run.rooms[run.roomId]!;
      expect(offers).toEqual(lying(world));
      expect(offers).toHaveLength(3);
      expect(new Set(offers.map(kindOf)).size, `seed ${seed}`).toBe(3);
      const { build } = world.player;
      for (const id of offers) expect(Object.values(build)).not.toContain(id);
      for (const id of offers) seen.add(id);
    }
    // Forty bays of the first sector show most of what there is.
    expect(seen.size).toBeGreaterThan(18);
  });

  it('lies beside a part that fell in the same place, not on it', () => {
    const { world, run } = makeRun(1);
    goTo(world, roomOf(run, 'fight')!);
    setLoot(world, 1);
    win(world);
    const { items } = world.floor;
    expect(items.length).toBeGreaterThan(2);
    const [last, before] = [items[items.length - 1]!, items[items.length - 2]!];
    const apart = Math.hypot(last.x - before.x, last.y - before.y);
    expect(apart).toBeGreaterThan(world.tuning.salvage.ringRadius);
  });

  it('is better with a prospector fitted, and no better with it offline', () => {
    const { world } = makeRun(1);
    world.player.build.head = 'prospector';
    expect(statsOf(world).luck).toEqual({ dropScale: 1.5, tierScale: 1.5 });
    world.player.armour.offline.head = true;
    expect(statsOf(world).luck).toBeNull();
  });

  it('depends on the seed and on what you kill and carry, and on nothing else in the fight', () => {
    /** What the first fight leaves when every kill pays, after this many other draws in the fight. */
    const fight = (seed: number, draws: number): string[] => {
      const { world, run } = makeRun(seed);
      goTo(world, roomOf(run, 'fight')!);
      setLoot(world, 1);
      for (let i = 0; i < draws; i++) world.rng.next();
      win(world);
      return lying(world);
    };
    expect(fight(3, 0)).toEqual(fight(3, 0));
    expect(fight(3, 7)).toEqual(fight(3, 0));
    expect(fight(4, 0)).not.toEqual(fight(3, 0));
  });
});
