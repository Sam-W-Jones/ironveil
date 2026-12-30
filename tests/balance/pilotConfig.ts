import { defineConfig } from 'vitest/config';

/** `npm run balance:pilot`: two processes play the runs, then the tables are printed. Not part of the tests. */
export default defineConfig({
  test: {
    include: ['tests/balance/pilotShard0.ts', 'tests/balance/pilotShard1.ts'],
    globalSetup: ['tests/balance/pilotReport.ts'],
    testTimeout: 7_200_000,
    maxWorkers: 2,
    fileParallelism: true,
    reporters: ['default'],
  },
});
