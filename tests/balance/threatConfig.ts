import { defineConfig } from 'vitest/config';

/** `npm run balance:threat`: see threat.ts. Not part of the tests. */
export default defineConfig({
  test: { include: ['tests/balance/threat.ts'], testTimeout: 7_200_000, reporters: ['default'] },
});
