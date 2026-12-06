import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths: the same build works locally, on GitHub Pages
  // under /ironveil/ and on any other static host.
  base: './',
  build: {
    // Phaser alone is about 1.4 MB minified; warn only if the bundle grows past that.
    chunkSizeWarningLimit: 1500,
  },
  test: {
    // Unit tests only; Playwright owns tests/e2e.
    include: ['tests/unit/**/*.test.ts'],
  },
});
