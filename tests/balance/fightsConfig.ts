import { defineConfig } from 'vitest/config';

/** `npm run balance:fights`: see fights.ts. Not part of the tests. */
export default defineConfig({
  test: { include: ['tests/balance/fights.ts'], testTimeout: 7_200_000, reporters: ['default'] },
});
