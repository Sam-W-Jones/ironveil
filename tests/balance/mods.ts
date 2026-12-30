import { describe, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { dealt, type Hand, type Scene } from '../unit/modMeasure';

/**
 * What each arm deals a second in the world, plain and modified: at one enemy,
 * at three in a row, and at one just off its aim, with the trigger held or let
 * go in time. The share of the time it was locked stands beside it.
 * Printed by `npm run balance:mods`.
 */
describe('arms and their modifiers', () => {
  it('deal, a second', () => {
    const content = loadBuiltInContent();
    const lines: string[] = [];
    const cols: [Scene, Hand][] = [
      ['one', 'held'],
      ['one', 'paced'],
      ['three', 'held'],
      ['three', 'paced'],
      ['off', 'paced'],
    ];
    lines.push('arm'.padEnd(26) + cols.map(([s, h]) => `${s}/${h}`.padStart(12)).join(''));
    for (const part of content.parts.values()) {
      if (
        part.slot !== 'arm' ||
        part.patternId === undefined ||
        part.tier === 'veil' ||
        part.tier === 'civil'
      )
        continue;
      const row = cols.map(([s, h]) => dealt(part.id, s, h));
      lines.push(
        part.id.padEnd(26) +
          row
            .map((r) => `${r.rate.toFixed(1)}(${Math.round(r.locked * 100)}%)`.padStart(12))
            .join(''),
      );
    }
    console.log(lines.join('\n'));
  });
});
