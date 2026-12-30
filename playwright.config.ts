import { defineConfig, devices } from 'playwright/test';

// The smoke test runs against the production build, served by `vite preview`
// on port 4173, or PW_PORT, so that two copies of the project can be tested at
// once. 127.0.0.1 rather than localhost avoids IPv6 lookups that can stall on
// Windows.
const PORT = process.env.PW_PORT ?? '4173';
const BASE_URL = `http://127.0.0.1:${PORT}/`;

export default defineConfig({
  testDir: './tests/e2e',
  // One test at a time, here and on GitHub. The stress checks time the game,
  // so nothing else may share the machine with them, and a test drawing
  // 2,000 bullets in software slows any test beside it.
  workers: 1,
  // GitHub splits the tests over several machines (--shard). This lets it split
  // between any two tests, rather than only between files, which differ a lot in
  // length. With one worker it changes nothing else.
  fullyParallel: true,
  // GitHub's machine draws a few frames a second, and the game slows down
  // rather than skip steps, so what takes seconds in play can take a minute
  // there. These only set how long a test waits, not what it accepts, so tests
  // leave both alone rather than set shorter ones of their own.
  timeout: 300_000,
  expect: { timeout: 60_000 },
  // On GitHub, failures also show as annotations on the run, which anyone
  // can read without signing in, unlike the run's log.
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    // A machine that already has a Chromium, but not the build this Playwright
    // would download, can name it here.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // PW_BUILT: test the build already in dist, as GitHub does.
    // Vite lets one preview run for each node_modules, which copies made with
    // git worktree may share. One with a port of its own is in nobody's way.
    command:
      `${process.env.PW_BUILT ? '' : 'npm run build && '}npx vite preview --host 127.0.0.1` +
      ` --port ${PORT} --strictPort${process.env.PW_PORT ? ' --bypass-lock' : ''}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
