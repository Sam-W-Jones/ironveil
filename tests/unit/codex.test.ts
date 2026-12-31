import { describe, expect, it } from 'vitest';
import {
  CODEX_KINDS,
  codexList,
  codexPage,
  entriesOf,
  entryAfter,
  timesText,
  UNKNOWN,
  type CodexKind,
} from '../../src/codex/codexModel';
import { enemyRows } from '../../src/codex/enemyStats';
import { loadBuiltInContent } from '../../src/data/content';
import type { Counts } from '../../src/save/runKeeper';

/** What the codex says, from the content and the record. */

const content = loadBuiltInContent();
const nothing: Counts = { parts: {}, enemies: {} };
/** One of everything. */
const everything: Counts = {
  parts: Object.fromEntries([...content.parts.keys()].map((id) => [id, 1])),
  enemies: Object.fromEntries([...content.enemies.keys()].map((id) => [id, 1])),
};
const pageOf = (kind: CodexKind, id: string, counts: Counts) =>
  codexPage(codexList(kind, content, counts), id, content, counts);

describe('the lists', () => {
  it('hold every part under its slot, and every enemy under the first sector it is met in', () => {
    const parts = codexList('parts', content, nothing);
    // Leaving out the strange ones, of which there may be any number.
    const usual = (id: string) => !content.parts.get(id)!.strange;
    expect(
      parts.groups.map(({ label, entries }) => [
        label,
        entries.filter(({ id }) => usual(id)).length,
      ]),
    ).toEqual([
      ['Cores', 6],
      ['Legs', 7],
      ['Arms', 17],
      ['Heads', 9],
      ['Back parts', 10],
    ]);
    const enemies = codexList('enemies', content, nothing);
    expect(enemies.groups.map(({ label }) => label)).toEqual(
      content.sectors.map(({ name }) => name),
    );
    for (const kind of CODEX_KINDS) {
      const ids = entriesOf(codexList(kind, content, nothing)).map(({ id }) => id);
      // A modified part has no page of its own: it counts toward the plain one.
      const plain = [...content[kind].keys()].filter((id) => !id.includes('+'));
      expect([...ids].sort()).toEqual(plain.sort());
    }
    // The boss of each sector is under it.
    const under = enemies.groups.map(({ entries }) => entries.map(({ id }) => id));
    expect(under[0]).toContain('gatekeeper');
    expect(under[1]).toContain('loom');
    expect(under[2]).toContain('paragon');
  });

  it('take in new content by themselves, even an enemy no sector has', () => {
    const more = loadBuiltInContent();
    const husk = more.enemies.get('husk')!;
    (more.enemies as Map<string, typeof husk>).set('stray', {
      ...husk,
      id: 'stray',
      name: 'Stray',
    });
    const { groups, total } = codexList('enemies', more, { parts: {}, enemies: { stray: 2 } });
    expect(total).toBe(content.enemies.size + 1);
    expect(groups.at(-1)).toEqual({
      label: 'Elsewhere',
      entries: [{ id: 'stray', known: true, name: 'Stray' }],
    });
  });

  it('name only what you have met, and count it', () => {
    const list = codexList('parts', content, { parts: { scattergun: 2, gone: 4 }, enemies: {} });
    const met = entriesOf(list).filter(({ known }) => known);
    expect(met).toEqual([
      { id: 'scattergun', known: true, name: content.parts.get('scattergun')!.name },
    ]);
    expect(list).toMatchObject({
      known: 1,
      total: [...content.parts.keys()].filter((id) => !id.includes('+')).length,
    });
    for (const { known, name } of entriesOf(list)) if (!known) expect(name).toBe(UNKNOWN);
  });

  it('are walked one by one, and stop at the ends', () => {
    const list = codexList('enemies', content, nothing);
    const all = entriesOf(list);
    expect(entryAfter(list, null, 0)).toBe(all[0]);
    expect(entryAfter(list, 'no such enemy', 1)).toBe(all[0]);
    expect(entryAfter(list, all[0]!.id, 1)).toBe(all[1]);
    expect(entryAfter(list, all[0]!.id, -1)).toBe(all[0]);
    expect(entryAfter(list, all[3]!.id, Infinity)).toBe(all.at(-1));
    expect(entryAfter(list, all[3]!.id, -Infinity)).toBe(all[0]);
  });
});

describe('a page', () => {
  it('of a part you have fitted says what the part says of itself, with all its numbers', () => {
    const page = pageOf('parts', 'scattergun', { parts: { scattergun: 3 }, enemies: {} });
    const part = content.parts.get('scattergun')!;
    expect(page).toMatchObject({
      known: true,
      name: part.name,
      group: 'Arms',
      description: part.description,
      count: 'Fitted 3 times',
    });
    expect(page.tier.toLowerCase()).toBe(part.tier);
    const every = [...content.parts.values()].filter(({ base }) => !base).length;
    expect(page.position).toMatch(new RegExp(`^\\d\\d / ${every}$`));
    // More than the refit bay has room for.
    expect(page.rows.map(({ label }) => label)).toEqual([
      'Damage / s',
      'Heat / s',
      'Heat load',
      'Weight',
      'Power draw',
    ]);
  });

  it('of what you have not met gives away nothing but its place', () => {
    for (const kind of CODEX_KINDS) {
      for (const [id, { name, description }] of content[kind]) {
        const page = pageOf(kind, id, nothing);
        expect(page).toMatchObject({ known: false, name: '—', tier: '—', description: '—' });
        expect(page.rows).toEqual([]);
        const text = JSON.stringify({ ...page, id: '' });
        expect(text, id).not.toContain(`"${name}"`);
        expect(text, id).not.toContain(description);
      }
    }
  });

  it('has a line more on each strange part, once you have fitted it', () => {
    for (const { id, slot, strange, base, note = '' } of content.parts.values()) {
      if (base) continue;
      expect(note !== '', id).toBe(strange === true);
      expect(pageOf('parts', id, everything).note, id).toBe(note);
      expect(pageOf('parts', id, nothing).note, slot).toBe('');
    }
  });

  it('has words for how often', () => {
    expect(timesText('parts', 0)).toBe('Not fitted yet');
    expect(timesText('parts', 1)).toBe('Fitted once');
    expect(timesText('enemies', 0)).toBe('Not destroyed yet');
    expect(timesText('enemies', 2)).toBe('Destroyed twice');
    expect(timesText('enemies', 41)).toBe('Destroyed 41 times');
  });

  it('of every part and enemy has numbers that fit their column', () => {
    for (const kind of CODEX_KINDS) {
      for (const { id } of entriesOf(codexList(kind, content, everything))) {
        const { rows, known, tier } = pageOf(kind, id, everything);
        expect(known).toBe(true);
        expect(tier, id).toMatch(/^[A-Z][a-z]+$/);
        expect(rows.length, id).toBeGreaterThanOrEqual(3);
        // The page has room for this many at 960 by 540.
        expect(rows.length, id).toBeLessThanOrEqual(9);
        for (const { label, text, share } of rows) {
          expect(label.length, `${id}: ${label}`).toBeLessThanOrEqual(13);
          expect(text, `${id}: ${label}`).toMatch(/^\d+(\.\d)?$/);
          expect(share).toBeGreaterThanOrEqual(0);
          expect(share).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe("an enemy's numbers", () => {
  const rowsOf = (id: string) =>
    Object.fromEntries(
      enemyRows(content.enemies.get(id)!, content).map(({ label, text }) => [label, text]),
    );

  it('are its own, with the hardest of its hits', () => {
    const husk = content.enemies.get('husk')!;
    expect(rowsOf('husk')).toMatchObject({
      Health: String(husk.health),
      'Speed, px/s': String(husk.moveSpeed),
      'Hit, pips': '1',
    });
    expect(rowsOf('husk')).not.toHaveProperty('Phases');
    expect(rowsOf('bulwark')).toHaveProperty('Plate arc, °');
    expect(rowsOf('warden')).toHaveProperty('Shields, px');
    expect(rowsOf('loom')['Phases']).toBe(String(content.enemies.get('loom')!.phases.length + 1));
  });

  it('are measured against those of its own rank', () => {
    for (const rank of ['common', 'boss'] as const) {
      const shares = [...content.enemies.values()]
        .filter((enemy) => enemy.rank === rank)
        .map((enemy) => enemyRows(enemy, content)[0]!.share);
      expect(Math.max(...shares)).toBe(1);
    }
  });
});

describe('the enemies', () => {
  it('describe themselves in a line as short as the parts do', () => {
    for (const { id, description } of content.enemies.values()) {
      expect(description.length, id).toBeLessThanOrEqual(95);
      expect(description, id).toMatch(/^[A-Z].*\.$/);
    }
  });
});

describe('the elite traits on an enemy page', () => {
  const traitsOf = (id: string) => pageOf('enemies', id, everything).traits;

  it('tell each sign, and what it does from elites.json', () => {
    const told = Object.fromEntries(traitsOf('husk').map(({ label, text }) => [label, text]));
    expect(told.Plated).toBe('A thick double ring. 2 times the health, 75% of the speed.');
    expect(told.Overcharged).toBe('A crackling ring. Fires 1.8 times as often.');
    expect(told.Swift).toBe('Streaks behind it. 60% faster.');
    expect(told.Volatile).toBe(
      'A broken ring that beats faster as its health falls. Bursts into 14 bullets when it dies.',
    );
  });

  it('are left out where a trait would change nothing, and for a boss', () => {
    // A trait that suits no enemy that never moves is no elite: see suits().
    for (const { id, moveSpeed, move, rank } of content.enemies.values()) {
      const labels = traitsOf(id).map(({ label }) => label);
      if (rank === 'boss') expect(labels, id).toEqual([]);
      else if (moveSpeed === 0 || move.kind === 'stand') expect(labels, id).not.toContain('Swift');
      else expect(labels, id).toContain('Swift');
    }
    expect(pageOf('enemies', 'husk', nothing).traits).toEqual([]);
  });

  it('say nothing of speed for an enemy that never moves', () => {
    const told = Object.fromEntries(traitsOf('sentry').map(({ label, text }) => [label, text]));
    expect(told.Plated).toBe('A thick double ring. 2 times the health.');
    for (const { text } of traitsOf('sentry')) expect(text).not.toMatch(/of the speed|% faster/);
  });

  it('say what each tier of a part means, for a part you have fitted', () => {
    const page = pageOf('parts', 'fission-core', everything);
    expect(page.tier).toBe('Civil');
    expect(page.tierLine).toMatch(/commonest/);
    expect(pageOf('parts', 'fission-core', nothing).tierLine).toBe('');
  });
});
