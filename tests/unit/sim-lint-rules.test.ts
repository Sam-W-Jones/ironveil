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
const IMPORTS = '@typescript-eslint/no-restricted-imports';
const BOUNDARY_RULES = [IMPORTS, 'no-restricted-properties', 'no-restricted-globals'];

describe('src/sim lint boundary', () => {
  it.each([
    ["import Phaser from 'phaser';\nexport default Phaser;", IMPORTS],
    ["import type { Scene } from 'phaser';\nexport type S = Scene;", IMPORTS],
    ["export * from 'phaser/src/math';", IMPORTS],
    ["import { tuning } from '../config/tuning';\nexport const t = tuning;", IMPORTS],
    [
      "import { loadBuiltInContent } from '../data/content';\nexport const c = loadBuiltInContent;",
      IMPORTS,
    ],
    ['export const r = Math.random();', 'no-restricted-properties'],
    ['export const t = Date.now();', 'no-restricted-globals'],
    ['export const d = new Date();', 'no-restricted-globals'],
    ['export const t = performance.now();', 'no-restricted-globals'],
    ['export const r = crypto.getRandomValues(new Uint32Array(1));', 'no-restricted-globals'],
  ])('flags %j inside src/sim', async (code, rule) => {
    expect(await ruleIds(code, SIM_FILE)).toContain(rule);
  });

  it.each([
    'export const answer = 6 * 7;',
    "import type { Tuning } from '../config/tuning';\nexport type T = Tuning;",
    "import type { Content } from '../data/content';\nexport type C = Content;",
  ])('allows %j inside src/sim', async (code) => {
    expect(await ruleIds(code, SIM_FILE)).toEqual([]);
  });

  it('does not apply the boundary outside src/sim', async () => {
    const ids = await ruleIds(
      "import Phaser from 'phaser';\nimport { tuning } from '../config/tuning';\n" +
        'export const r = Math.random() * Phaser.Math.TAU * tuning.view.width * Date.now();',
      GAME_FILE,
    );
    for (const rule of BOUNDARY_RULES) expect(ids).not.toContain(rule);
  });
});
