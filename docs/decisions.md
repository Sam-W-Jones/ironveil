# Decisions

Choices made while building that the handover does not cover. Newest entries go at the bottom of each phase.

## Phase 0 (6 Dec 2026)

Approved with the Phase 0 plan:

- **TypeScript 6.0.3, not 7.** typescript-eslint 8.x supports only TypeScript below 6.1, and TypeScript 7 has no compiler API yet. Revisit when typescript-eslint supports 7.
- **`playwright` only, no `@playwright/test`.** The `playwright` package contains the test runner. Configs and specs import from `playwright/test`.
- **Two extra dev dependencies approved:** `typescript-eslint`, because ESLint cannot parse TypeScript without it, and `@eslint/js`, for ESLint's recommended rules.
- **CI uses official GitHub Actions** from github.com/actions. Playwright's Chromium is downloaded locally and in CI.
- **Hosting is GitHub Pages from a public repo.**
- **`docs/handover.md` and `docs/design.md` stay off GitHub.** They state the story's hidden truths, so they are listed in `.gitignore` and live only on the dev machine. CI does not need them. For the same reason, the story guardrail in `CLAUDE.md` points to the handover instead of naming the truths. The first push included the docs, so `main` was force-pushed with a clean commit. GitHub may keep the old commit reachable by its direct link until it cleans up; the human accepted that.
- **The seed lives in the URL** as `?seed=<n>`, a whole number from 0 to 4294967295. If it is missing or invalid, the game picks one and writes it into the URL with `history.replaceState`, so a session can always be reproduced.
- **Phaser skills come from `node_modules/phaser/skills`,** which matches the pinned version. The copy on GitHub's `master` already describes unreleased 4.3 features. CLAUDE.md has one extra line saying so.
- **Additions to the handover's wording:**
  - a `preview` npm script for the smoke test;
  - `performance.now` banned in `src/sim` along with `Date.now`;
  - the lint-rule test kept in `tests/unit`;
  - the renderer name shown in the boot scene, so a silent fallback from WebGL to Canvas is visible.

Smaller technical choices:

- **mulberry32 is the seeded generator:** tiny, fast, with 32-bit state. Its known limit, skipping some 32-bit outputs, does not matter for a game. SplitMix32 is a drop-in alternative if it ever does.
- **A relative base path (`base: './'`).** One build works locally, on Pages under `/ironveil/` and on any other static host. `vite preview` and Playwright therefore serve at the server root.
- **Node 26 LTS,** pinned in `.nvmrc`, which CI also reads.
- **GitHub Actions are referenced by major version tag,** such as `@v7`.
- **Prettier leaves `CLAUDE.md`, `docs/handover.md` and `docs/design.md` alone,** so they keep the handover's exact text and layout.
- **LF line endings, set in `.gitattributes`,** because this machine's Git sets `core.autocrlf=true`.
- **The branch was renamed with `git symbolic-ref HEAD refs/heads/main`,** because Git 2.29 cannot rename a branch before its first commit.
- **Zod is installed when first used** (Phase 1 data files), so Phase 0 carries no unused packages.
- **Type-checking covers `src` and `tests` only.** Vite, Vitest and Playwright load their own config files, so `@types/node` is not needed.
- **The smoke test runs against the production build** (`vite preview` on 127.0.0.1:4173), so it checks what gets deployed. It saves its screenshot under `test-results/` and attaches it to the HTML report in `playwright-report/`.
- **Prettier style:** single quotes and 100-character lines. Everything else uses Prettier's defaults.
- **Phaser's audio is off (`audio: { noAudio: true }`) until Phase 1,** which plays sound through the Web Audio API directly. Phaser's boot banner still says "Web Audio", because it reports what the browser supports rather than what the game uses.
- **Vite's chunk-size warning starts at 1500 kB,** because Phaser alone is about 1.4 MB minified.
- **The play area has a dark floor colour (`#0b0d12`) on a black page,** so the scaled 960 × 540 area is visible. Phase 1's readability pass sets the real palette.
- **`.claude/launch.json` starts the dev server** for the Claude desktop app's preview pane.
- **`index.html` declares an empty favicon,** so the browser never requests `/favicon.ico`. That request's 404 would log a console error and fail the smoke test.
- **Pages deploys the build that was tested.** The test job uploads its `dist/` as the Pages artifact, and the deploy job only publishes it, so nothing is rebuilt after the checks. Only pushes to `main` deploy. A deployment that has started is never cancelled by a newer push; the newer one waits its turn.
