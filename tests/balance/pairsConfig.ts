import { defineConfig } from 'vitest/config';

/** `npm run balance:pairs`: see pairs.ts. Not part of the tests. */
export default defineConfig({
  test: { include: ['tests/balance/pairs.ts'], testTimeout: 7_200_000, reporters: ['default'] },
});
