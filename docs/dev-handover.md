# Developer handover

How to pick this project up on another computer, and where it stands. This
file is public and holds no story: see "The private docs" below. It is
updated with every task, alongside [log.md](log.md).

_Last updated: 30 Dec 2026, after Phase 5._

## What it is

A browser mecha bullet-hell roguelike (working title Ironveil), in
TypeScript (strict), three.js 0.188, Phaser 4.2.1 and Vite, with Zod for content data,
Vitest for unit tests and Playwright for browser tests.

- Repository: https://github.com/Sam-W-Jones/ironveil
- Live build: https://sam-w-jones.github.io/ironveil/ (updated by every push to `main` that passes CI)

## Setting up a new computer

1. Install Node 26 (the version in `.nvmrc`) and Git.
2. Clone and install:
   ```
   git clone https://github.com/Sam-W-Jones/ironveil.git
   cd ironveil
   npm ci
   npx playwright install chromium
   ```
3. Copy the two private docs into `docs/` (see below).
4. Check it all works: `npm run lint`, `npm test`, `npm run test:e2e`.

On Windows, if Git Bash cannot find `node`, put Node's folder on the path:
`export PATH="/c/Program Files/nodejs:$PATH"`.

## The private docs

`docs/handover.md` and `docs/design.md` are the game's design and story
documents. They hold story spoilers, so `.gitignore` keeps them out of the
repository on purpose, and they must never be pushed. Copy them to the new
computer by hand (a USB stick or a private cloud folder), into `docs/`.
Before any commit, `git check-ignore docs/handover.md docs/design.md`
should print both paths.

`CLAUDE.md` refers to them, and so do the plans: "read docs/handover.md
and docs/design.md before large changes". Without them you can still
build, test and play, but not judge story or design questions.

## Commands

| Command            | What it does                                                       |
| ------------------ | ------------------------------------------------------------------ |
| `npm run dev`      | Dev server at http://localhost:5173                                |
| `npm test`         | Unit tests (Vitest). Add `-- --maxWorkers 2` to keep the load down |
| `npm run test:e2e` | Browser tests (Playwright). Builds first, then serves on port 4173 |
| `npm run lint`     | ESLint and the Prettier check                                      |
| `npm run format`   | Prettier, writing the fixes                                        |
| `npm run build`    | Production build into `dist/`                                      |

The browser tests run one at a time (`workers: 1`) against the production
build. `frame-rate.spec.ts` needs a graphics card: it skips itself on
GitHub, and fails locally if the browser draws in software.

## Playing and the debug panel

Move with WASD, aim with the mouse, fire with the left button, and dash
with Space or the right button. Q uses the part on your back, if it has a use.

The game opens on a run: three sectors of rooms, each with a boss at its far
end. A fight locks the doors until it is won. E then opens the refit bay on
the parts lying in the room, repairs you at a salvage bay's bench, or rides
the lift once a boss is dead. Going down ends the run. On the summary, Enter
starts a new one and R plays the same seed again.

In the refit bay, 1 to 6, up and down or
a click pick a slot; left and right browse the parts on the floor that fit
it; Enter or the Equip button fits the one shown; X takes a part off; and
Esc leaves. Drag to turn the mech.

Six of the parts are Veil-touched. Each gives the build some exposure, which
the bay then shows, and exposure brings phantoms: enemy bullets that cannot
hurt you, drawn as rings with a dark middle.

C opens the codex between fights, with a page for every part and enemy: one
you have not fitted or destroyed yet is a dark shape with no name. The arrows
or WASD browse, and C or Esc closes it.

The browser keeps the run in progress, the codex's counts and the record of
past runs, all under one key of its `localStorage` (`ironveil.save`).

URL options:

- `?debug=1` opens the debug panel. The backquote key toggles it. Every
  tuning value and content number is editable there, and "Copy changes"
  gives the edits as JSON.
- `?mode=sandbox` opens the one room of Phase 1, where Husks keep coming, and E
  works on any part in reach, mid-fight or not. `?stress` implies it.
- `?seed=N` fixes the seed. The same seed and inputs replay the same run.
  Such a run counts in the codex, but leaves the saved run and the record alone.
- `?continue=1` takes up the saved run, if there is one.
- `?stress=N` keeps N enemy bullets flying.
- `?quality=low`, `medium` or `high` fixes how much the 3D picture draws.
  Without it, the game guesses from the graphics driver, and steps down if
  frames run late.
- `?build=ID` starts with a build from `src/data/builds.json`: `start` (the
  default), `light` or `heavy`.

## Where things are

- `src/sim`: the simulation. Plain TypeScript: no Phaser, no `Math.random`,
  no `Date`. It steps at a fixed 60 Hz with the seeded generator in
  `rng.ts`. `world.ts` holds the step order. A run is in `run.ts` (what
  changes it) and `runState.ts` (what others ask about it), its maps in
  `map.ts`, its fights in `waves.ts` and what they pay in `loot.ts`. An enemy's
  way of moving is in `enemyMoves.ts` and its attacks in `attacks.ts`; which it
  has is data. Bullets are in `bulletStore.ts` and `bullets.ts`, and lobbed
  shells in `shells.ts`. The Veil-touched parts have a file each: `phantoms.ts`,
  `echoes.ts`, `stillness.ts`, `sight.ts` and `heat.ts` (the core that burns),
  with the slip legs in `dash.ts`.
- `src/game`: Phaser, and what joins the pieces. `GameScene` steps the
  world, and draws the bullets and the hitbox. `HudScene` draws the HUD.
  `pictures.ts` draws the 3D picture under them, and fades between the fight
  and the bay. Sound is in `gameAudio.ts`, `soundCues.ts` and `synth.ts`.
- `src/stage`: the fight in 3D, in three.js: the room, the mechs, the enemies,
  the parts on the floor and the effects. It reads the world and never
  changes it. `space.ts` is the only place that maps the room to 3D. The light
  is in `sectorLight.ts` (each sector's own), `fightLights.ts` and
  `glows.ts` (what the bullets throw on the floor).
- `src/bay`: the refit bay. `bayStage.ts` is its 3D scene, `bayView.ts` its
  words and buttons (HTML), and `bayInfo.ts` works out what they say.
  `studio.ts` is the dark studio it stands in, which the codex shares.
- `src/codex`: the codex. `codexModel.ts` works out what it says, `codex.ts`
  opens and closes it, and the rest is its model and its page.
- `src/save`: what the browser keeps. `saves.ts` is the one object to ask,
  `runKeeper.ts` decides when a run is saved and what counts, and `record.ts`
  is the shape of it all. The saved state of a run is `src/sim/snapshot.ts`.
- `src/models`: the model kit and every shape, built in code: no model files.
  `mech.ts` puts a whole mech together, and `machine.ts` an enemy.
  Content picks shapes by the names in `src/data/modelIds.ts`.
- `dev`: pages for looking at one thing at a time on the dev server:
  `/dev/viewer.html` (models), `/dev/room.html` (the fight's stage),
  `/dev/run.html` (any room of a run) and `/dev/bay.html` (the bay). They are not in the build.
- `src/data`: content as JSON, checked by the Zod schemas in `schemas.ts`.
  New content should not need new code.
- `src/config`: every tunable number. `tuning.ts` takes in
  the other files there. Each shows in the debug panel.
- `src/ui`: the debug panel, and the summary at the end of a run.
- `tests/unit`, `tests/e2e`: the tests. `tests/e2e/game.ts` has the shared
  browser helpers. The game exposes its state to tests through
  `window.ironveil` (`src/game/testHook.ts`).
- `docs/plans`: one plan per phase, approved before building.
- `docs/decisions.md`: every choice the plans left open, task by task.
- `docs/log.md`: what each task did, with its results.

## How the work runs

These are the working agreements so far. Most are in `CLAUDE.md`. The rest
are listed here because Claude's memory stays on the machine it was made
on.

- **Phases and plans:** each phase starts with a plan in `docs/plans/`,
  built only once approved. The current phase is named in `CLAUDE.md`.
- **One task at a time,** each started when asked.
- **Before every commit:** lint and tests pass, and the private docs are
  still ignored.
- **After each task:**
  - push to `main` and check that GitHub's CI passed;
  - check that the live site serves the same script as the local build, by
    comparing the `assets/index-*.js` name in `dist/index.html` with the
    live page's;
  - update `docs/log.md` and this file in the same commit;
  - end with a playtest note: how to run it, what to try, and which tuning
    values matter.
- **Decisions:** log unplanned choices in `docs/decisions.md`.
- **Rules for the code:** ask before adding a dependency. Use Phaser 4 APIs
  only (see `node_modules/phaser/skills`). Keep files to about 300 lines.
- **Story:** in-game text may hint at the story's hidden truths but never
  state them. The plans are public, so they hold no story either.
- **Keep the computer's load light:** one Playwright worker, Vitest with
  `--maxWorkers 2`, one full browser run per task, no multi-agent
  workflows without asking first, and stop dev servers when done.
- **Feel:** the human judges feel. Nobody claims something feels good.

## CI and deploys

`.github/workflows/ci.yml` runs on every push. It lints, runs the unit
tests, builds and runs the browser tests in Chromium's headless shell. A
push to `main` that passes every check deploys `dist/` to GitHub Pages.

When CI fails, the failing browser tests show as annotations on the run,
readable without signing in. The smoke-test screenshot and report are kept
as a run artifact for 14 days.

## Where it stands

- **Phase 0 (setup) and Phase 1 (one room, one enemy, the core feel):** done.
- **Phase 2 (parts):** done, and approved on 29 Dec 2026.
- **Phase 2b (the 3D look):** built. The plan is `docs/plans/phase-2b.md`.
- **Phase 3 (a run):** built. The plan is `docs/plans/phase-3.md`.
- **Phase 4 (loot and enemies):** built. The plan is `docs/plans/phase-4.md`.
- **Phase 5 (the veil, the codex and saves):** built. The plan is `docs/plans/phase-5.md`.
- **Phase 6 (menus, settings, a controller, music):** being built in the same
  long unattended run. See `docs/plans/roadmap.md` for what it holds and how
  the work is run while the human is away.

## Open questions and known issues

- **Waiting on feedback:** the 3D look and its camera tilt (Phase 2b), the
  new sounds' levels (Phase 2, task 10), and the presets' weight (task 11).
- **Both presets weigh more than their legs carry,** as the plan set them:
  the light build runs at 96% speed, the heavy one at 76%.
- **How hard a run is has not been judged.** The test bot lost every run in
  which it could be hurt, but it dodges poorly. Unhurt, its runs take 12 to
  16 minutes, its boss fights 44 to 62 seconds at the median, and it finds
  about 19 parts and 9 offers a run.
- **To watch for in a playtest:** the Bulwark's fights vary most in length;
  the Paragon lands the most hits on the bot; and a badly damaged mech may
  need long to clear the Loom's Gnats.
- **A mech in Veil-touched parts** reads as a near-black shape in the third
  sector, where little is lit. Its lamp and pale eyes are what show.
- **`tuning.ts`** is 307 lines, over the 300-line guide.
- **Two close colours:** the Husk's warning and its hit flash, both from
  Phase 1, are only ΔE 19.5 apart. They are never on screen at the same
  moment.
- **The scanner's lime** is as bright as your cyan bullets, so only the hue
  separates them where they cross.
