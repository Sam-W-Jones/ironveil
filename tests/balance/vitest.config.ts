import { defineConfig } from 'vitest/config';

/**
 * `npm run balance` and those that begin with it, each of which names its
 * files. Not part of the tests: they print numbers, check nothing, and take
 * minutes.
 */
export default defineConfig({
  test: {
    include: [
      'tests/balance/{arms,bossFuzz,bossOrbit,bosses,endings,fights,graze,layouts,mods,pairs,runs,threat}.ts',
    ],
    testTimeout: 7_200_000,
    reporters: ['default'],
  },
});
