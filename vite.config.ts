import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths: the same build works locally, on GitHub Pages
  // under /ironveil/ and on any other static host.
  base: './',
  build: {
    // Phaser and three.js together are about 2.1 MB minified; warn only if the bundle grows well past that.
    chunkSizeWarningLimit: 2600,
  },
  test: {
    // Unit tests only; Playwright owns tests/e2e.
    include: ['tests/unit/**/*.test.ts'],
    // Some check thousands of bullets one by one. The usual 5 s can run out on
    // a busy machine, and none of them measures time.
    testTimeout: 30_000,
  },
});
