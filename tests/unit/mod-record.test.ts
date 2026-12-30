import { describe, expect, it } from 'vitest';
import { codexList, codexPage, entriesOf } from '../../src/codex/codexModel';
import { loadBuiltInContent } from '../../src/data/content';
import { isPlain, remakeMods } from '../../src/data/mods';
import { contentChanges, contentFiles } from '../../src/ui/changes';
import { textOf } from '../../src/save/saves';
import type { Counts } from '../../src/save/runKeeper';
import { fingerprint } from '../../src/save/record';

/** How parts with modifiers sit in the codex, the content hash and the debug panel (Phase 10). */

const content = loadBuiltInContent();
const none: Counts = { parts: {}, enemies: {} };
const only = (parts: Record<string, number>): Counts => ({ parts, enemies: {} });

describe('the codex', () => {
  it('has one page for each plain part, and none for the made ones', () => {
    const ids = entriesOf(codexList('parts', content, none)).map(({ id }) => id);
    expect(ids).toHaveLength([...content.parts.values()].filter(isPlain).length);
    expect(ids.some((id) => id.includes('+'))).toBe(false);
  });

  it('counts a modified part toward its plain one, with the modifiers met on its page', () => {
    const record = only({ 'autocannon+twin': 2, autocannon: 1, 'autocannon+cool': 1 });
    const list = codexList('parts', content, record);
    const page = codexPage(list, 'autocannon', content, record);
    expect(page.count).toBe('Fitted 4 times');
    expect(page.mods.map(({ label }) => label)).toEqual(['Twin', 'Cool']);
    expect(page.mods[0]!.text).toBe(content.mods.get('twin')!.line);
  });

  it('knows a part from its modified copy alone, and lists no modifier it has not met', () => {
    const record = only({ 'autocannon+seeking': 1 });
    const list = codexList('parts', content, record);
    const page = codexPage(list, 'autocannon', content, record);
    expect(page.known).toBe(true);
    expect(page.mods.map(({ label }) => label)).toEqual(['Seeking']);
    expect(codexPage(list, 'scattergun', content, record).mods).toEqual([]);
  });

  it('counts an upgraded part, and its modifier, and says what both upgrades of a part do', () => {
    const record = only({ 'autocannon+twin^flakbelt': 1, 'null-core': 1 });
    const list = codexList('parts', content, record);
    const page = codexPage(list, 'autocannon', content, record);
    expect(page).toMatchObject({ known: true, count: 'Fitted once' });
    expect(page.mods.map(({ label }) => label)).toEqual(['Twin']);
    const lines = content.upgradesOf.get('autocannon')!.map(({ line }) => line);
    expect(page.upgrades.map(({ text }) => text)).toEqual(lines);
    expect(lines).toHaveLength(2);
    // None of the Veil's has any, and a part you have not fitted keeps them to itself.
    expect(codexPage(list, 'null-core', content, record).upgrades).toEqual([]);
    expect(
      codexPage(codexList('parts', content, none), 'autocannon', content, none).upgrades,
    ).toEqual([]);
  });

  it('reads an older record, which has plain parts only, as it always did', () => {
    const record = only({ autocannon: 3, scattergun: 1 });
    const list = codexList('parts', content, record);
    expect(list.known).toBe(2);
    const page = codexPage(list, 'autocannon', content, record);
    expect(page.count).toBe('Fitted 3 times');
    expect(page.mods).toEqual([]);
  });
});

describe('the content hash', () => {
  const text = (c = content): string => fingerprint(textOf(c));

  it('is the same with or without the parts that were made', () => {
    const bare = loadBuiltInContent();
    const maps = bare as unknown as { parts: Map<string, unknown>; patterns: Map<string, unknown> };
    for (const id of [...maps.parts.keys()]) if (id.includes('+')) maps.parts.delete(id);
    for (const id of [...maps.patterns.keys()]) if (id.includes('+')) maps.patterns.delete(id);
    expect(text(bare)).toBe(text());
  });

  it('changes with a plain part and with a modifier', () => {
    const edited = loadBuiltInContent();
    const gun = edited.parts.get('autocannon')!;
    if (gun.slot !== 'arm') throw new Error('not an arm');
    (gun as { heatPerShot: number }).heatPerShot += 1;
    expect(text(edited)).not.toBe(text());
    const modded = loadBuiltInContent();
    modded.mods.get('twin')!.effects[0]!.add = 2;
    expect(text(modded)).not.toBe(text());
  });
});

describe('the debug panel', () => {
  it('shows and keeps the files only, and mods.json with them', () => {
    const files = contentFiles(content);
    expect(Object.keys(files)).toContain('mods.json');
    expect((files['parts.json'] as { id: string }[]).every(({ id }) => !id.includes('+'))).toBe(
      true,
    );
    expect(contentChanges(content, loadBuiltInContent())).toEqual({});
  });

  it('carries an edit to a plain part to the modified ones, and says which it could not', () => {
    const edited = loadBuiltInContent();
    const gun = edited.parts.get('autocannon')!;
    if (gun.slot !== 'arm') throw new Error('not an arm');
    (gun as { heatPerShot: number }).heatPerShot = 3;
    const kept = remakeMods(edited.mods, edited.parts, edited.patterns);
    expect(kept).toEqual([]);
    const cool = edited.parts.get('autocannon+cool')!;
    if (cool.slot !== 'arm') throw new Error('not an arm');
    expect(cool.heatPerShot).toBeCloseTo(3 * 0.7, 5);
    const twin = edited.parts.get('autocannon+twin')!;
    expect(twin.id).toBe('autocannon+twin');
    // An edit to the modifier does too.
    edited.mods.get('cool')!.effects[0]!.mul = 0.5;
    remakeMods(edited.mods, edited.parts, edited.patterns);
    expect(
      (edited.parts.get('autocannon+cool') as { heatPerShot: number }).heatPerShot,
    ).toBeCloseTo(1.5, 5);
  });

  it('leaves a made part as it was, and names it, when an edit would break the rules', () => {
    const edited = loadBuiltInContent();
    const before = structuredClone(edited.parts.get('hover-legs+chained'));
    for (const effect of edited.mods.get('chained')!.effects) {
      if (effect.add !== undefined) effect.add = 0;
      else effect.mul = 1;
    }
    const kept = remakeMods(edited.mods, edited.parts, edited.patterns);
    expect(kept).toContain('hover-legs+chained');
    expect(edited.parts.get('hover-legs+chained')).toEqual(before);
  });
});
