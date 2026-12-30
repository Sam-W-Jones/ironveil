import { defineConfig } from 'vitest/config';

/** `npm run balance`: not part of the tests, since it checks nothing and takes minutes. */
export default defineConfig({
  test: {
    include: ['tests/balance/runs.ts', 'tests/balance/graze.ts', 'tests/balance/layouts.ts'],
    testTimeout: 3_600_000,
    reporters: ['default'],
  },
});
