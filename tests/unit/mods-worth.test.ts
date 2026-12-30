import { describe, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { dealt, type Hand, type Scene } from './modMeasure';

declare const process: {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdout: { write(text: string): void };
};

describe('the table', () => {
  it.runIf(process.env.MOD_TABLE === '1')(
    'prints',
    () => {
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
      process.stdout.write(`\n${lines.join('\n')}\n`);
    },
    600_000,
  );
});
