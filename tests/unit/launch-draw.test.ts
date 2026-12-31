import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { drawLaunch, fits, oddChance, QUIRKS } from '../../src/launch/draw';
import { launchFacts, type LaunchFacts } from '../../src/launch/facts';
import { loadBuiltInLaunches } from '../../src/launch/loadLaunches';
import { afterLaunch, LaunchMemory, noMemory, type Memory } from '../../src/launch/memory';
import { schedule } from '../../src/launch/schedule';
import { SaveSchema, type PastRun } from '../../src/save/record';
import { memory as shelf } from './shelves';

const sets = loadBuiltInLaunches();
const odds = defaultTuning().launch;
const content = loadBuiltInContent();

const facts = (over: Partial<LaunchFacts> = {}): LaunchFacts => ({
  ending: 'lost',
  place: 'Upper Yards',
  enemy: 'a Ram',
  exposure: 0,
  ...over,
});
/** A memory that has seen many launches, none of them odd. */
const seasoned = (over: Partial<Memory> = {}): Memory => ({ ...noMemory(), launches: 9, ...over });
const SEEDS = 4000;
const draw = (f: LaunchFacts, m: Memory, seed: number) => drawLaunch(sets, f, m, odds, seed);

const run = (over: Partial<PastRun> = {}): PastRun => ({
  seed: 1,
  won: false,
  sector: 2,
  steps: 900,
  kills: 4,
  level: 0,
  buildId: 'standard',
  ...over,
});

describe('how the last run is read for the words', () => {
  const read = (past: PastRun[], runs = past.length) => launchFacts(past, runs, content);
  const ram = [...content.enemies.values()].find(({ name }) => name === 'Ram')!;

  it('is a first launch only while no run has been recorded', () => {
    expect(read([], 0).ending).toBe('first');
    expect(read([run()]).ending).toBe('lost');
    // Only the last ten runs are kept, but the count goes on.
    expect(read([], 12).ending).toBe('first');
  });

  it('tells a lost run from one ended from the menu and from a won one', () => {
    expect(read([run({ quit: true })]).ending).toBe('ended');
    expect(read([run({ won: true })]).ending).toBe('won');
    expect(read([run({ won: true, quit: true })]).ending).toBe('won');
  });

  it('names where it ended and what destroyed the mech', () => {
    const now = read([run({ sector: 2, by: ram.id, exposure: 3 })]);
    expect(now.place).toBe(content.sectors[1]?.name);
    expect(now.enemy).toBe('a Ram');
    expect(now.exposure).toBe(3);
  });

  it('copes with a record from before it noted any of this', () => {
    const old = SaveSchema.parse({
      past: [{ seed: 1, won: false, sector: 1, steps: 5, kills: 0 }],
      runs: 1,
    }).past;
    const now = read([...old]);
    expect(now).toMatchObject({ ending: 'lost', enemy: null, exposure: 0 });
    expect(now.place).toBe(content.sectors[0]?.name);
  });

  it('knows no place for a sector the game does not have', () => {
    expect(read([run({ sector: 99 })]).place).toBeNull();
  });
});

describe('which launch words fit', () => {
  it('go by how the last run ended, with any fitting always', () => {
    const [any] = sets.filter(({ when, odd }) => when === 'any' && odd);
    for (const ending of ['first', 'lost', 'ended', 'won'] as const) {
      expect(fits(any!, facts({ ending, place: 'P', enemy: 'E' }))).toBe(true);
    }
    const [won] = sets.filter(({ when }) => when === 'won');
    expect(fits(won!, facts({ ending: 'won' }))).toBe(true);
    expect(fits(won!, facts({ ending: 'lost' }))).toBe(false);
  });

  it('wait for what they name to be known', () => {
    const place = sets.find(({ id }) => id === 'last-contact')!;
    const enemy = sets.find(({ id }) => id === 'still-there')!;
    expect(fits(place, facts())).toBe(true);
    expect(fits(place, facts({ place: null }))).toBe(false);
    expect(fits(enemy, facts({ enemy: null }))).toBe(false);
  });

  for (const ending of ['first', 'lost', 'ended', 'won'] as const) {
    it(`for a ${ending} run are drawn from its own sets, filled in, over many seeds`, () => {
      const f = facts({ ending, place: 'Upper Yards', enemy: 'a Ram' });
      for (let seed = 0; seed < 300; seed++) {
        const { plan } = draw(f, seasoned(), seed);
        expect(plan.set.when === 'any' || plan.set.when === ending).toBe(true);
        for (const { text } of plan.lines) expect(text).not.toMatch(/[{}]/);
      }
    });
  }

  it('say the place and the enemy as the record has them', () => {
    const f = facts({ place: 'Upper Yards', enemy: 'the Loom' });
    const texts = new Set<string>();
    for (let seed = 0; seed < 400; seed++) {
      for (const { text } of draw(f, noMemory(), seed).plan.lines) texts.add(text);
    }
    expect([...texts].some((t) => t.includes('Upper Yards'))).toBe(true);
    expect([...texts].some((t) => t.includes('the Loom'))).toBe(true);
  });

  it('never use a set that names what is not known', () => {
    const f = facts({ place: null, enemy: null });
    for (let seed = 0; seed < 400; seed++) {
      const { plan } = draw(f, seasoned(), seed);
      expect(plan.lines.some(({ text }) => /\{/.test(text))).toBe(false);
      expect(plan.set.id).not.toBe('last-contact');
    }
  });

  it('give the same draw for the same seed', () => {
    expect(draw(facts(), seasoned(), 77)).toEqual(draw(facts(), seasoned(), 77));
  });
});

describe('hearing every set before hearing one again', () => {
  it('goes through all of the sets that fit before it repeats one', () => {
    const f = facts({ ending: 'ended' });
    // Odd launches are out of it: the first launches never have them.
    let memory = noMemory();
    const fitting = sets.filter((s) => fits(s, f) && !s.odd).map(({ id }) => id);
    const heard: string[] = [];
    for (let i = 0; i < fitting.length; i++) {
      const next = draw(f, { ...memory, launches: 0 }, 1000 + i);
      heard.push(next.plan.set.id);
      memory = next.memory;
    }
    expect(new Set(heard).size).toBe(fitting.length);
    // And then it begins again.
    const again = draw(f, { ...memory, launches: 0 }, 5);
    expect(fitting).toContain(again.plan.set.id);
    expect(again.memory.heard).toEqual([again.plan.set.id]);
  });

  it('keeps what was heard for a different ending until it comes round', () => {
    const lost = draw(facts({ ending: 'lost' }), noMemory(), 3);
    const won = draw(facts({ ending: 'won' }), lost.memory, 3);
    expect(won.memory.heard).toContain(lost.plan.set.id);
    expect(won.memory.heard).toContain(won.plan.set.id);
  });

  it('counts the launch, and whether it was odd', () => {
    expect(afterLaunch(noMemory(), 'a', false)).toEqual({
      heard: ['a'],
      launches: 1,
      lastOdd: false,
      knowsSkip: false,
    });
    const seen = { heard: ['a'], launches: 4, lastOdd: false, knowsSkip: true };
    expect(afterLaunch(seen, 'b', true)).toEqual({
      heard: ['a', 'b'],
      launches: 5,
      lastOdd: true,
      knowsSkip: true,
    });
  });
});

describe('the odd launches', () => {
  const rate = (f: LaunchFacts, m: Memory): number => {
    let odd = 0;
    for (let seed = 0; seed < SEEDS; seed++) if (draw(f, m, seed).plan.set.odd) odd++;
    return odd / SEEDS;
  };

  it('are never heard in the first three launches', () => {
    for (let launches = 0; launches < 3; launches++) {
      expect(rate(facts({ exposure: 20 }), { ...noMemory(), launches })).toBe(0);
    }
  });

  it('are never heard twice running', () => {
    expect(rate(facts({ exposure: 20 }), seasoned({ lastOdd: true }))).toBe(0);
  });

  it('come about as often as the tuning says', () => {
    expect(odds.oddChance).toBe(0.07);
    expect(rate(facts(), seasoned())).toBeGreaterThan(0.05);
    expect(rate(facts(), seasoned())).toBeLessThan(0.09);
  });

  it('come more often for each point of exposure the last mech carried, up to a most', () => {
    expect(oddChance(odds, facts({ exposure: 0 }), seasoned())).toBeCloseTo(0.07);
    expect(oddChance(odds, facts({ exposure: 5 }), seasoned())).toBeCloseTo(0.17);
    expect(oddChance(odds, facts({ exposure: 50 }), seasoned())).toBeCloseTo(0.3);
    const some = rate(facts({ exposure: 5 }), seasoned());
    expect(some).toBeGreaterThan(0.14);
    expect(some).toBeLessThan(0.2);
    const most = rate(facts({ exposure: 50 }), seasoned());
    expect(most).toBeGreaterThan(0.27);
    expect(most).toBeLessThan(0.33);
  });

  it('count a won run for none of its exposure', () => {
    expect(oddChance(odds, facts({ ending: 'won', exposure: 9 }), seasoned())).toBeCloseTo(0.07);
  });

  it('fit as the ordinary ones do', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const f = facts({ ending: 'won', exposure: 50 });
      const { plan } = draw(f, seasoned(), seed);
      expect(plan.set.when === 'any' || plan.set.when === 'won').toBe(true);
    }
  });

  it('are staged with one small thing from a short list, and an ordinary launch with none', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < SEEDS; seed++) {
      const { plan } = draw(facts({ exposure: 50 }), seasoned(), seed);
      expect(plan.quirk === null).toBe(plan.set.odd !== true);
      if (plan.quirk) seen.add(plan.quirk);
    }
    expect([...seen].sort()).toEqual([...QUIRKS].sort());
  });

  it('are drawn from the odd sets alone', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const { plan, memory } = draw(facts({ exposure: 50 }), seasoned(), seed);
      expect(memory.lastOdd).toBe(plan.set.odd === true);
    }
  });

  it('vary the staging a little from launch to launch', () => {
    const looks = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const { look } = draw(facts(), seasoned(), seed).plan;
      looks.add(JSON.stringify([look.side, look.number]));
    }
    expect(looks.size).toBeGreaterThan(10);
  });
});

describe('how long the words stay', () => {
  const { launch: time, words } = defaultTuning();
  const lines = (...texts: string[]) => texts.map((text) => ({ who: 'control' as const, text }));

  it('is a base and a time for each letter, one line after another', () => {
    const { slots, end } = schedule(
      lines('Hatch in five.', 'A much longer line than that one is, and then some more of it.'),
      time,
      words,
    );
    expect(slots[0]!.from).toBe(time.leadMs);
    // A short line stays its floor, and a long one a base and a time for each letter.
    expect(slots[0]!.to - slots[0]!.from).toBe(words.floorMs);
    expect(slots[1]!.to - slots[1]!.from).toBe(
      words.baseMs + words.letterMs * slots[1]!.line.text.length,
    );
    expect(slots[1]!.from - slots[0]!.to).toBe(time.gapMs);
    expect(slots[1]!.to - slots[1]!.from).toBeGreaterThan(slots[0]!.to - slots[0]!.from);
    expect(end).toBe(slots[1]!.to);
  });

  it('keeps a line up longer the longer it is', () => {
    for (const set of sets) {
      const { slots } = schedule(set.lines, time, words);
      slots.forEach((slot, i) => {
        expect(slot.to - slot.from).toBeGreaterThanOrEqual(2400);
        // A pause in which nothing is said, between one line and the next.
        if (i > 0) expect(slot.from - slots[i - 1]!.to).toBeGreaterThanOrEqual(400);
        if (i > 0) expect(slot.from).toBeGreaterThanOrEqual(slots[i - 1]!.to);
      });
    }
  });
});

describe('what the browser remembers of the launches', () => {
  it('is kept apart from the record, and read again', () => {
    const held = shelf();
    const first = new LaunchMemory(() => held);
    first.keep(afterLaunch(first.now, 'seat', false));
    expect(JSON.parse(held.held['ironveil.launch']!)).toMatchObject({
      heard: ['seat'],
      launches: 1,
    });
    expect(new LaunchMemory(() => held).now.heard).toEqual(['seat']);
  });

  it('starts again from nothing when what it holds cannot be read, or the browser refuses', () => {
    expect(new LaunchMemory(() => shelf({ 'ironveil.launch': '{nope' })).now).toEqual(noMemory());
    const refusing = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    const memory = new LaunchMemory(() => refusing);
    expect(() => memory.keep(afterLaunch(memory.now, 'a', false))).not.toThrow();
    expect(memory.now.launches).toBe(1);
  });
});
