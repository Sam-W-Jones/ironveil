import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Proves the src/sim boundary rules in eslint.config.js actually fire.
// The files linted here do not need to exist: ESLint lints the given text
// as if it lived at that path.

const eslint = new ESLint();

async function ruleIds(code: string, filePath: string): Promise<(string | null)[]> {
  const results = await eslint.lintText(code, { filePath });
  // An empty result means no config matched the path, which would make
  // every assertion below pass for the wrong reason.
  expect(results).toHaveLength(1);
  return results[0]!.messages.map((message) => message.ruleId);
}

const SIM_FILE = 'src/sim/lint-fixture.ts';
const GAME_FILE = 'src/game/lint-fixture.ts';

describe('src/sim lint boundary', () => {
  it.each([
    ["import Phaser from 'phaser';\nexport default Phaser;", 'no-restricted-imports'],
    ["import type { Scene } from 'phaser';\nexport type S = Scene;", 'no-restricted-imports'],
    ["export * from 'phaser/src/math';", 'no-restricted-imports'],
    ['export const r = Math.random();', 'no-restricted-properties'],
    ['export const t = Date.now();', 'no-restricted-properties'],
    ['export const t = performance.now();', 'no-restricted-properties'],
  ])('flags %j inside src/sim', async (code, rule) => {
    expect(await ruleIds(code, SIM_FILE)).toContain(rule);
  });

  it('allows plain code inside src/sim', async () => {
    expect(await ruleIds('export const answer = 6 * 7;', SIM_FILE)).toEqual([]);
  });

  it('does not apply the boundary outside src/sim', async () => {
    const ids = await ruleIds(
      "import Phaser from 'phaser';\nexport const r = Math.random() * Phaser.Math.TAU;",
      GAME_FILE,
    );
    expect(ids).not.toContain('no-restricted-imports');
    expect(ids).not.toContain('no-restricted-properties');
  });
});
