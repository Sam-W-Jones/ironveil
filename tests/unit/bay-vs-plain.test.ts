import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { partRows } from '../../src/bay/bayStats';

/** What a modified part says it changes from the plain one, gains as well as costs. */
describe('the line against the plain part', () => {
  const content = loadBuiltInContent();
  const changes = (id: string): string[] => {
    const part = content.parts.get(id)!;
    const plain = content.parts.get(part.base!)!;
    return partRows(part, plain, content, Infinity, true)
      .filter(({ delta }) => delta !== '')
      .map(({ label, delta }) => `${label} ${delta}`);
  };

  it('shows what a gun gains from nothing, not only what it costs', () => {
    expect(changes('autocannon+piercing')).toContain('Pierces +1');
    expect(changes('autocannon+seeking')).toContain('Homing, °/s +90');
  });

  it('counts one dash as the plain legs have, so one more reads as +1', () => {
    expect(changes('hover-legs+chained')).toContain('Dashes +1');
    expect(changes('sprint-legs+chained')).toContain('Dashes +1');
  });

  it('adds nothing against a part of its own kind when asked as before', () => {
    const rows = partRows(
      content.parts.get('autocannon+piercing')!,
      content.parts.get('scattergun')!,
      content,
    );
    expect(rows.find(({ label }) => label === 'Homing, °/s')).toBeUndefined();
  });
});
