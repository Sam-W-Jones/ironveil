# Developer handover

How to pick this project up on another computer, and where it stands. This
file is public and holds no story: see "The private docs" below. It is
updated with every task, alongside [log.md](log.md).

_Last updated: 30 Dec 2026, after Phase 8._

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

| Command                  | What it does                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run dev`            | Dev server at http://localhost:5173                                                                                                                                                  |
| `npm test`               | Unit tests (Vitest). Add `-- --maxWorkers 2` to keep the load down                                                                                                                   |
| `npm run test:e2e`       | Browser tests (Playwright). Builds first, then serves on port 4173                                                                                                                   |
| `npm run lint`           | ESLint and the Prettier check                                                                                                                                                        |
| `npm run format`         | Prettier, writing the fixes                                                                                                                                                          |
| `npm run build`          | Production build into `dist/`                                                                                                                                                        |
| `npm run balance`        | A bot plays 30 seeds with each build and prints how long all took. `RUNS=100` plays more, and `STRAIGHT=1` goes straight for the bosses                                              |
| `npm run balance:pilot`  | The Pilot, a test player that sees, waits and dodges as a person does, plays every fight or every boss at three levels of skill, and says how often it is hit and by what. See below |
| `npm run balance:fights` | The bot plays every fight many times, and prints a score for each: what the grades rest on. `ONLY=first-ram` plays that one                                                          |

`npm run balance` also plays every layout of a fight, and says how long each takes.

The Pilot is in `tests/balance` (the files that begin with `pilot`, with `skills.ts`,
`seen.ts` and `hazards*.ts`). `PILOT_MODE`, `PILOT_BUILDS`, `PILOT_SKILLS`,
`PILOT_LEVELS`, `PILOT_SEEDS`, `PILOT_FIRST` and `PILOT_OUT` choose what it plays
and where the figures go. `bossDuel.ts`, `bossOrbit.ts` and `endings.ts` fight one
boss alone, walk round it, and look for fights that do not end. Teach the
Pilot each new attack, or its figures for it mean nothing.

The browser tests run one at a time (`workers: 1`) against the production
build. All of them take about 20 minutes on a machine that draws in software.
GitHub splits them over eight machines (`--shard`), which test the build that
`main` then publishes. `frame-rate.spec.ts` needs a graphics card: it skips
itself on GitHub, and fails locally if the browser draws in software.

## Playing and the debug panel

The game opens on the title: Continue, New run, How to play, Codex and Settings. New run
picks a starting build, of which two are closed at first, and takes a seed.
Settings are kept: sound, picture, bullet colours, an assist, and the keys.

| To                       | Keys and mouse        | Controller           |
| ------------------------ | --------------------- | -------------------- |
| Move                     | WASD or the arrows    | Left stick           |
| Aim, fire                | Mouse, left button    | Right stick, trigger |
| Dash                     | Space or right button | A or right bumper    |
| Use the back part        | Q                     | Left bumper          |
| Refit, repair, ride      | E                     | X                    |
| Codex, between fights    | C                     | View                 |
| Pause, or leave a screen | Esc                   | Menu, or B           |

A run is three sectors of rooms, each with a boss at its far end. A fight
locks the doors until it is won, and a sign at each door shows what the next
one pays: an arm, a core or legs, a head or back part, a repair, or two parts.
An elite room pays a choice of two. The pale crates in some rooms break, by
your shots, theirs, a shell or a charge, and stay broken. E then opens the refit bay on the parts
lying in the room, repairs you at a salvage bay's bench, or rides the lift
once a boss is dead. Going down ends the run.

In the refit bay, 1 to 6, up and down or
a click pick a slot; left and right browse the parts on the floor that fit
it; Enter or the Equip button fits the one shown; X takes a part off; and
Esc leaves. Drag to turn the mech.

Six of the parts are Veil-touched. Each gives the build some exposure, which
the bay then shows, and exposure brings phantoms: enemy bullets that cannot
hurt you, drawn as rings with a dark middle.

The codex has a page for every part and enemy: one you have not fitted or
destroyed yet is a dark shape with no name.

The browser keeps the run in progress, the codex's counts, the settings and
the record of past runs, all under one key of its `localStorage` (`ironveil.save`).

URL options. Any that names a seed, a mode, a build or `continue` starts at once, without the title:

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
  `map.ts`, how the seed turns a room over in `turn.ts`, its fights in `waves.ts`, and what they pay in `prizes.ts` and `loot.ts`. An enemy's
  way of moving is in `enemyMoves.ts` and its attacks in `attacks.ts`; which it
  has is data. Bullets are in `bulletStore.ts` and `bullets.ts`, and lobbed
  shells in `shells.ts`; what a threat level changes is in `threat.ts`, and two
  bodies that are one enemy in `pair.ts`; near misses are in `graze.ts`, and the crates that break in
  `crates.ts`. The Veil-touched parts have a file each: `phantoms.ts`,
  `echoes.ts`, `stillness.ts`, `sight.ts` and `heat.ts` (the core that burns),
  with the slip legs in `dash.ts`. A boss's way in is `bossSpot.ts` and its end
  `bossFall.ts`; `makers.ts` remembers who fired what, so that the summary can
  name what ended a run.
- `src/game`: Phaser, and what joins the pieces. `GameScene` steps the
  world, and draws the bullets and the hitbox. `HudScene` draws the HUD.
  `pictures.ts` draws the 3D picture under them, and fades between the fight
  and the bay. Sound is in `gameAudio.ts`, `soundCues.ts` and `synth.ts`,
  and music in the four files that begin with `music`. The HUD's sizes and
  places are in `hudLayout.ts`, and its short notes in `hudNotes.ts`. The map's
  signs are in `signs.ts`, and the same signs at the doors in `doorSigns.ts`.
- `src/stage`: the fight in 3D, in three.js: the room, the mechs, the enemies,
  the parts on the floor and the effects. It reads the world and never
  changes it. `space.ts` is the only place that maps the room to 3D. A sector's
  floor and walls are in `floorKinds.ts` and its cover in the files that begin with
  `coverForms`; crates are in `crateActors.ts`, and the marks a fight leaves in
  `scars.ts`. The light
  is in `sectorLight.ts` (each sector's own), `fightLights.ts` and
  `glows.ts` (what the bullets throw on the floor). What a hit lights is in
  `enemyHits.ts`, the elites' signs in `eliteSigns.ts`, your own mech's lights
  in `mechLights.ts`, and how machines come apart in `bossFall.ts`, `wreck.ts`
  and `mechBreakup.ts`.
- `src/bay`: the refit bay. `bayStage.ts` is its 3D scene, `bayView.ts` its
  words and buttons (HTML), and `bayInfo.ts` works out what they say.
  `studio.ts` is the dark studio it stands in, which the codex shares.
- `src/codex`: the codex. `codexModel.ts` works out what it says, `codex.ts`
  opens and closes it, `traits.ts` tells what an elite does, and the rest is
  its model and its page.
- `src/save`: what the browser keeps. `saves.ts` is the one object to ask,
  `runKeeper.ts` decides when a run is saved and what counts, and `record.ts`
  is the shape of it all. The saved state of a run is `src/sim/snapshot.ts`.
- `src/models`: the model kit and every shape, built in code: no model files.
  `mech.ts` puts a whole mech together, and `machine.ts` an enemy.
  Content picks shapes by the names in `src/data/modelIds.ts`.
- `dev`: pages for looking at one thing at a time on the dev server:
  `/dev/viewer.html` (models), `/dev/room.html` (the fight's stage),
  `/dev/run.html` (any room of a run, or any layout, turned any way, by its
  options), `/dev/cover.html` (every form of cover and crate), `/dev/scars.html` (the marks a fight
  leaves), `/dev/foes.html` (enemies: elites, hits
  and a boss's fall, by its options), `/dev/bay.html` (the bay) and
  `/dev/menu.html` (any menu). They are not in the build.
- `src/data`: content as JSON, checked by the Zod schemas in `schemas.ts`.
  New content should not need new code.
- `src/menu`: the title, pause, settings, new-run and summary screens, all HTML.
  `menus.ts` opens them, and `menuHost.ts` holds the open ones and the focus.
- `src/input`: keys and controllers. `bindings.ts` is what each key does,
  `gamepad.ts` reads a controller, and `names.ts` is what the prompts call it all.
- `src/config`: every tunable number. `tuning.ts` takes in
  the other files there. Each shows in the debug panel.
- `src/ui`: the debug panel.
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
- **Phase 6 (menus, settings, a controller, music):** built. The plan is `docs/plans/phase-6.md`.
- **Phase 7 (fights you can read):** built. The plan is `docs/plans/phase-7.md`.
- **Phase 8 (choices):** built. The plan is `docs/plans/phase-8.md`.
- **Phase 9 (places):** built. The plan is `docs/plans/phase-9.md`.
- **Phase 10 (reasons to return):** built. The plan is `docs/plans/phase-10.md`.

Phases 2b to 6 were built in one long unattended run: see
`docs/plans/roadmap.md`. Phase 7 began a second one, after five reviews of the
game: `docs/plans/roadmap-2.md` has the rest. None of it has been played by
a person yet. [playtest.md](playtest.md) lists what to try.

## Open questions and known issues

- **A boss's wreck** is about 35 loose meshes, so its room draws about twice as
  much as before, steadily. If a real graphics card minds, join the pieces into
  one mesh once they have landed.
- **A boss can be set down under its own name card,** or behind the panel at
  the bottom left: it is placed inside the view, which knows nothing of the HUD.
- **Waiting on feedback:** the 3D look and its camera tilt (Phase 2b), the
  new sounds' levels (Phase 2, task 10), and the presets' weight (task 11).
- **Phase 9's look was reviewed at 1280 by 720 and high quality only,** in
  short fights. A change of quality or lost graphics in the middle of a fight
  full of marks and broken crates has not been tried.
- **Ten crates make your bullets' step about 60% dearer** than ten blocks of
  cover do. It is still well under a millisecond with 2,000 bullets.
- **Both presets weigh more than their legs carry,** as the plan set them:
  the light build runs at 96% speed, the heavy one at 76%.
- **The Turnstile's back is safe in its first two phases** if you keep walking
  round with it. The plan wants a safe side; whether it is too safe is for a playtest.
- **The Pilot reads bullets exactly,** so it makes fights look safer than they
  are. Its newcomer wins 5 of 20 against the Turnstile and 1 of 20 against the
  Twain with nothing but the first gun, against 11 of 20 for their opposite numbers.
- **How hard a run is has not been judged.** When it can be hurt, the test bot
  won 13 of 300 runs, but it dodges poorly. Unhurt, its median run takes 10.5
  to 12.6 minutes, its median boss 29 to 53 seconds, and it finds about 27
  parts a run. `npm run balance` measures all this again.
- **To watch for in a playtest:** the bot's runs ended most often at the
  Gatekeeper, in the Bulwark's line, at the mortar nests and at the Paragon.
- **Nobody has heard the music or the newer sounds.** Their notes and levels
  were checked by tests only.
- **The frame rate on a graphics card** has not been measured since Phase 2.
  `frame-rate.spec.ts` does that, and needs one.
- **GitHub draws about 3 frames a second.** If a browser test fails only there,
  suspect that first.
- **Real controllers** have not been tried: the tests make one up.
- **A dozen files** are over the 300-line guide, `GameScene.ts` the longest at
  about 375. The last phase of the roadmap tidies them.
- **Two close colours:** the Husk's warning and its hit flash, both from
  Phase 1, are only ΔE 19.5 apart. They are never on screen at the same
  moment.
- **The scanner's lime** is as bright as your cyan bullets, so only the hue
  separates them where they cross.
