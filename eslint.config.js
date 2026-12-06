import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const NO_PHASER = 'src/sim is plain TypeScript: render in src/game instead.';
const NO_RANDOM = 'src/sim must be deterministic: use the seeded RNG in src/sim/rng.ts.';
const NO_CLOCK =
  'src/sim must be deterministic: use the fixed simulation step, not the wall clock.';
const NO_SHARED_VALUES =
  'src/sim receives tuning and content through createWorld: import their types only (import type).';

export default defineConfig([
  globalIgnores(['dist/', 'coverage/', '.vitest/', 'playwright-report/', 'test-results/']),
  {
    files: ['**/*.{js,mjs,ts}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  {
    // Architecture rules 1 and 2: the simulation never imports Phaser and
    // never reads randomness or time from outside the simulation. It also
    // never reaches for the live tuning or content objects, so every world
    // uses only what it was given.
    files: ['src/sim/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'phaser', message: NO_PHASER }],
          patterns: [
            { group: ['phaser/*'], message: NO_PHASER },
            {
              group: ['**/config/*', '**/data/*'],
              allowTypeImports: true,
              message: NO_SHARED_VALUES,
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: NO_RANDOM },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: NO_CLOCK },
        { name: 'performance', message: NO_CLOCK },
        { name: 'crypto', message: NO_RANDOM },
      ],
    },
  },
]);
