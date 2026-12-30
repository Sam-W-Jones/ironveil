import { describe, expect, it } from 'vitest';
import { ContentError } from '../../src/data/checks';
import launches from '../../src/data/launches.json';
import { loadBuiltInLaunches } from '../../src/launch/loadLaunches';
import { namesIn, parseLaunches } from '../../src/launch/schema';

const set = (over: object = {}) => ({
  id: 'x',
  when: 'lost',
  lines: [{ who: 'control', text: 'Hatch in five.' }],
  ...over,
});
/** A file that has a plain set for every ending, plus `more`. */
const file = (...more: object[]) => [
  set({ id: 'first', when: 'first' }),
  set({ id: 'lost' }),
  set({ id: 'ended', when: 'ended' }),
  set({ id: 'won', when: 'won' }),
  ...more,
];

describe('the launch words', () => {
  it('are in the file, and it passes its checks', () => {
    const sets = loadBuiltInLaunches();
    expect(sets.length).toBe(launches.length);
    expect(sets.length).toBeGreaterThan(20);
  });

  it('give every id once, and name only a place or an enemy', () => {
    const sets = loadBuiltInLaunches();
    expect(new Set(sets.map(({ id }) => id)).size).toBe(sets.length);
    for (const one of sets) {
      for (const name of namesIn(one)) expect(['place', 'enemy']).toContain(name);
    }
  });

  it('have a plain set for every way a run ends, and some that are odd', () => {
    const sets = loadBuiltInLaunches();
    for (const when of ['first', 'lost', 'ended', 'won'] as const) {
      const plain = sets.filter((s) => s.when === when && !s.odd && namesIn(s).size === 0);
      expect(plain.length, when).toBeGreaterThan(0);
    }
    expect(sets.filter((s) => s.odd).length).toBeGreaterThan(5);
  });

  it('may have a line with no name beside it, and only control or the pilot otherwise', () => {
    const who = new Set(loadBuiltInLaunches().flatMap(({ lines }) => lines.map((l) => l.who)));
    expect([...who].map(String).sort()).toEqual(['control', 'null', 'pilot']);
  });

  it('refuse a repeated id', () => {
    expect(() => parseLaunches(file(set({ id: 'lost' })))).toThrow(/used twice/);
  });

  it('refuse a when that is not known, a who that is not known and extra fields', () => {
    expect(() => parseLaunches(file(set({ id: 'a', when: 'later' })))).toThrow(ContentError);
    expect(() =>
      parseLaunches(file(set({ id: 'a', lines: [{ who: 'ship', text: 'Hello.' }] }))),
    ).toThrow(ContentError);
    expect(() => parseLaunches(file(set({ id: 'a', mood: 'dark' })))).toThrow(ContentError);
    expect(() => parseLaunches(file(set({ id: 'a', lines: [] })))).toThrow(ContentError);
  });

  it('refuse a name in braces that the game cannot fill, and a stray brace', () => {
    const text = (words: string) => set({ id: 'a', lines: [{ who: null, text: words }] });
    expect(() => parseLaunches(file(text('In the {sector}.')))).toThrow(/not known/);
    expect(() => parseLaunches(file(text('In the {place.')))).toThrow(/stray brace/);
    expect(() => parseLaunches(file(text('In the {place}.')))).not.toThrow();
  });

  it('refuse a set for a first launch that names something, since nothing is known then', () => {
    const named = set({ id: 'a', when: 'first', lines: [{ who: null, text: 'The {place}.' }] });
    expect(() => parseLaunches(file(named))).toThrow(/first launch/);
  });

  it('refuse a file with no plain set for some ending', () => {
    expect(() => parseLaunches([set({ id: 'only' })])).toThrow(/no plain set/);
  });
});
