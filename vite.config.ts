import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths: the same build works locally, on GitHub Pages
  // under /ironveil/ and on any other static host.
  base: './',
  build: {
    // Phaser is about 1.2 MB minified; warn if any one file grows well past that.
    chunkSizeWarningLimit: 1400,
    rolldownOptions: {
      output: {
        // Each library has a file of its own, whose name changes only with the library. A new
        // version of the game then leaves both in the browser's cache. The page asks for the
        // three files at once (modulepreload), not one after another.
        codeSplitting: {
          groups: [
            { name: 'phaser', test: /node_modules[\\/]phaser[\\/]/, priority: 2 },
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    // Unit tests only; Playwright owns tests/e2e.
    include: ['tests/unit/**/*.test.ts'],
    // Some check thousands of bullets one by one. The usual 5 s can run out on
    // a busy machine, and none of them measures time.
    testTimeout: 30_000,
  },
});
