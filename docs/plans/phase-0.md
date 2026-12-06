# Phase 0 plan: setup

Approved 6 Dec 2026. Decisions 1, 2 and 4: yes. Decision 3: host on GitHub Pages, but keep `docs/handover.md` and `docs/design.md` off GitHub.

Done 6 Dec 2026: approved by the human after the first deploy.

**Done when** a push to `main` passes lint, unit tests and the smoke test on GitHub, then publishes the game to https://sam-w-jones.github.io/ironveil/. You open that link and see a 960 × 540 screen showing the seed, the frame rate and the renderer. Adding `?seed=42` to the link shows 42. When you confirm, I mark Phase 0 done in `CLAUDE.md`.

## Decisions for you

You can answer in one line, for example "1 yes, 2 yes, 3 public is fine, 4 push freely".

1. **Packages.** May I add `typescript-eslint`? It's required, because ESLint can't read TypeScript without it. May I also add `@eslint/js`, ESLint's standard rule set? It's optional and I recommend yes. If anything else turns out to be needed, most likely `@types/node`, I'll stop and ask.
2. **Downloads and CI.** May I use six official GitHub Actions (from github.com/actions) for CI and Pages, and download the Chromium browser Playwright needs, on this PC and in CI?
3. **Hosting and a public repo.** On the free plan, GitHub Pages (the handover's default) needs the repo to stay public. Pushing `docs/handover.md` and `docs/design.md` would then publish the story's two hidden truths. Is that OK? If not, I can keep those two docs out of git so they stay only on this PC, or we can pick another host.
4. **Pushing.** May I push to `main` after each finished task without asking? The first push would come at the end of Housekeeping. CI runs from the CI task on.

## Things only you can do

- **Now:** install Node.js 26 LTS from nodejs.org, then restart Claude Code so it can find `node`. I can do Housekeeping while you install it; every task after that needs Node.
- **At the first push:** if a GitHub sign-in window opens, complete it.
- **Just before the Deploy task, when I ask:** on GitHub, open the repo's Settings → Pages → Source and choose GitHub Actions.

## Defaults I'll take

I'll log these in `docs/decisions.md`. Tell me if you object to any.

- **TypeScript 6.0.3, not 7.** The lint tool doesn't support TypeScript 7 yet.
- **`playwright` only.** Its test runner is built in, so nothing beyond the approved list is needed.
- **The seed lives in the URL** as `?seed=<whole number>`, from 0 to 4294967295. If it's missing or invalid, the game picks one and writes it into the URL, so every session can be reproduced.
- **Phaser's skills come from the installed package** (`node_modules/phaser/skills`, which matches the pinned version), not from GitHub, whose copy already covers the unreleased 4.3. `CLAUDE.md` is the handover's section as written, plus one line saying this.
- **Small additions to the handover:**
  - a `preview` script for the smoke test;
  - `performance.now` banned in `src/sim` along with `Date.now`;
  - the test for the lint rule kept in `tests/unit`;
  - the scene also shows the renderer name, so a silent fallback from WebGL is visible.

Smaller technical choices go straight into `docs/decisions.md`. They are the mulberry32 random-number generator, a relative base path, Node pinned in `.nvmrc`, Action version tags, and Prettier leaving `CLAUDE.md` and the two exported docs alone.

## Tasks

I'll do one task at a time. From Scaffold on, lint and tests pass before every commit. Each task ends with a playtest note: how to run it, what to try, and which tuning values matter most (usually none in Phase 0).

1. **Housekeeping.** This needs no Node.
   - Move the two docs from the repo root to `docs/handover.md` and `docs/design.md`.
   - Rename the branch from `master` to `main` before the first commit, so GitHub and Pages use `main`.
   - Add `.gitignore`, `CLAUDE.md` and `docs/decisions.md`, which holds the defaults above.
   - Add `.gitattributes` to keep LF line endings. Otherwise this PC's Git converts files to CRLF and the Prettier check fails.
   - Make the first commit, including this plan.
2. **Scaffold and tooling.**
   - Add `package.json` with exact versions. Phaser is pinned to the current 4.x from `npm view phaser version`, which is 4.2.1 today.
   - Add strict TypeScript, Vite, Vitest, ESLint and Prettier configs, `index.html` and `src/main.ts`.
   - Add scripts: `dev`, `build` (type-check, then Vite build), `test`, `test:e2e`, `lint` (ESLint, then a Prettier check), `format` and `preview`. Vitest runs only `tests/unit`, and Playwright runs only `tests/e2e`.
   - Create the handover's folders, with a `.gitkeep` in any folder that would be empty. Of the files in its tree, only `src/sim/rng.ts` and `src/config/tuning.ts` are made in Phase 0. `tuning.ts` starts with the 960 × 540 logical resolution.
   - Add the `src/sim` lint rule: no `phaser` imports and no `Math.random`, `Date.now` or `performance.now`. A unit test lints sample code to prove each rule fires inside `src/sim` and not outside it.
   - I'll write all of this from scratch, because the official Phaser template is out of date and sends usage data to Phaser.
3. **Seeded RNG.** Write `src/sim/rng.ts` with tests that check:
   - the same seed gives the same sequence;
   - seeds 1 and 2 give different values;
   - results stay in range;
   - a fixed seed gives known values, so an accidental change to the algorithm fails a test.
4. **Boot scene.** One Phaser scene at 960 × 540, scaled to fit the window. It shows the seed, the frame rate and the renderer (WebGL or Canvas).
5. **Smoke test.** Playwright builds and serves the site, loads the page and waits two seconds. It fails on any console error or uncaught exception, and saves a screenshot.
6. **CI.** `.github/workflows/ci.yml` runs on every push: install, lint, unit tests, build and the smoke test. It attaches the screenshot and test report to each run, under Actions → the run → Artifacts.
7. **Deploy.** Add a job that runs only on pushes to `main`, after the tests pass, and publishes the build that was tested. Then I push and send you links to the Actions run and the live game.

## Not in Phase 0

Everything in Phase 1 stays out: the arena, input, the fixed-step world loop, bullets, the debug panel and sound. So does the handover's "Not yet" list.

## Risks

- **The first CI run may fail while installing packages.** The package list is made on Windows and CI runs Linux. If that happens, I'll fix it in the next commit.
- **Ignore the frame rate in CI screenshots.** CI has no graphics card, so judge the frame rate on your own machine.
