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

A run begun from New run goes launch, landing, play, and each is ended by a
press of its own: any key, button or click. The press does nothing else, and a
key held through one does not end the next. A boss has an entrance when you
meet it and an end when it falls; the world waits while any scene plays, so a
seed and its inputs still give the same run. Settings has `Cutscenes`, on or
off. With less movement asked for, the camera stands still.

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
- `?scenes=0` turns every cutscene off, whatever the setting says. Nearly all
  browser tests use it. Without it, a run begun from the address plays a
  landing in its first room. The launch plays only from New run on the title.
- `?landing=ID` plays one landing at every arrival, by its id in `scenes.json`:
  `hard-drop`, `burn`, `skid`, `pod`, `break-in`, `kick-off`, `anchor` or `roll`.
- `?launch=N` fixes the draw of the launch's words and its odd moments by a
  seed. `?launchstep=N` makes each frame of the launch count for N
  milliseconds, so that a test or a film does not depend on the frame rate.
  `?score=ID` picks its music: `cold`, `drive` or `machine`.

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
- `src/stage/scenes`: the player of a scripted scene, in three.js. It reads
  a scene from `src/data/scenes.json` and the world, and never changes the
  world. `begin.ts` makes a showing and chooses where it stands in the room
  (`ways.ts`, `sceneRoom.ts`, `sight.ts`). `track.ts` reads a scene's keys at
  any time, `sceneRun.ts` runs it, `cuePlayer.ts` plays its cues (dust,
  sparks, jets, light, shake, sound, marks, captions), and `sceneCamera.ts`
  and `besideShot.ts` place the camera. `leftOut.ts` and `inTheWay.ts` leave
  out cover that would spoil a picture, and `pod.ts`, `rubble.ts` and
  `scenery.ts` are the things a scene brings. `yours.ts` puts your mech's own
  parts into a pose.
- `src/game/cutscenes.ts` decides when a scene plays and hands the world
  back after it. `landings.ts` draws which landing comes, `bossWatch.ts` sees
  a boss come and fall, `bossGlance.ts` turns the view to one that wakes out
  of sight, `sceneFrame.ts` is the bars, the words and the skip hint,
  `sceneSounds.ts` the sounds of the scenes, and `scenesWanted.ts` the setting
  and `?scenes=0`. `src/input/skipping.ts` says which presses may end a
  scene or the launch.
- `src/launch`: the launch from the ship. `launch.ts` plays it,
  `timeline.ts` lays its shots on one beat, `shots.ts` is the camera of each,
  `acting.ts` poses the mech, and `breech.ts`, `barrel.ts`, `ship.ts`,
  `tunnel.ts` and `sky.ts` are what it passes through. The flames are in
  `flames.ts`, in `jetsOf`. `draw.ts` chooses the words and an odd launch,
  `memory.ts` remembers what was heard, and `words.ts` and `radio.ts` say
  them. The words are in `src/data/launches.json`. How bright each shot is, as
  a share of the whole, is in `src/config/launchShotTuning.ts`, and `levels.ts`
  reads it.
- The launch's music: a take is a file in `src/launch/takes` that gives its
  notes for the launch's cues, with `writing.ts` to help. `score.ts` holds it to
  the breath and the dark ring, `voicesLow.ts`, `voicesHard.ts` and
  `voicesHeld.ts` play it, and `desk.ts` is the mix. `launchAudio.ts` puts it
  and the effects on the clock.
- Doors: `src/sim/doors.ts`. `isLocked` is the one place that says whether a
  room is locked: from the step you enter it until its fight is won. The look
  is in `src/stage/doorBars.ts` and `doorBarForms.ts`, its times in
  `doorTimes.ts`, and the bars on the map in `src/game/runMap.ts`.
- Legs: `src/stage/thrusters.ts` is how each kind of legs burns, `mechMotion.ts`
  and `bodywork.ts` the whole body's springs, `dashPoses.ts` a dash for each
  kind of legs, and `src/models/tracks.ts` the crawler's tracks. Where the
  flames come out is in `src/models/forms/legJets.ts`.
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
  `/dev/menu.html` (any menu), `/dev/scenes.html` (any scene, stopped at any
  moment) and `/dev/launch.html` (any moment of the launch). They are not in
  the build.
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

## Adding to the arrivals

Scenes are data. A scene is in `src/data/scenes.json`, checked by
`sceneSchemas.ts` and `sceneContent.ts`, and its times are shares of its
length (0 to 1). `/dev/scenes.html` shows it while you write it:
`?scene=ID&t=0.5` stops it at a moment, and `?strip=12&to=1.12` lays out twelve
moments side by side (past 1 the play goes on from there). Also `?build=`,
`?core=`, `?legs=`, `?left=`, `?right=`, `?head=`, `?back=` for your mech,
`?sector=` and `?seed=` for the room, `?way=` for which of its ways it goes,
`?still=1` for less movement and `?brief=1` for one seen before. For a boss,
`?wait=` seconds and `?door=1` say how long after the doors lock, and whether
you have just walked in.

- **A landing.** Add a scene with `"kind": "landing"` and a new id. It needs
  a `cast` (the mech's path and poses), `shots` and `cues`, and its last shot
  must go `home`, to the view the fight is seen from. `unfit` names the legs
  it does not suit (`reversed`, `four`, `six`, `tracks`), and `vary` how much
  one showing differs from the next. `scenes.keptOut` counts how many of the
  last landings are kept out of the draw, and the draw always leaves two.
  A cue can say `"legs": "cushioned"` (hover legs only) or `"touching"`.
  A shot can have its own `six` values for six legs.
- **A boss's entrance or end.** Add two scenes with `"kind": "entrance"` and
  `"end"` and `"boss"` set to the boss's id in `enemies.json`. They are found
  by that id, so no code is needed. A boss that is not a mech is posed with
  `machine` keys, and one that is with `pose` keys. An end may give `falls`,
  when it comes apart, over the fall in `src/stage/bossFall.ts`. `beside` on a
  shot takes you or the second of a pair into it. The `caption` cue sets the
  name card.
- **A cue.** A kind of cue is in `sceneCues.ts`, and is played in `cuePlayer.ts`.
  A sound is one of `SCENE_SOUNDS` there, with its numbers in
  `sceneTuning.ts` and its voice in `src/game/sceneSounds.ts`.
- **A launch line.** Add a set to `src/data/launches.json`: an id, a `when`
  (`first`, `lost`, `ended`, `won` or `any`), and one to four lines, each
  from `control`, `pilot` or nobody. Only `{place}` and `{enemy}` may be
  named in a line, and not in a set for a first launch. Each ending needs at
  least one plain set that names nothing. `"odd": true` marks one heard only
  now and then. `launch-content.test.ts` runs the checks.
- **An odd launch.** Add its name to `QUIRKS` in `src/launch/draw.ts`, stage it
  in `breech.ts` (and where the sound is, `launchAudio.ts`), and nothing
  else remarks on it.
- **A launch shot.** Add it to `SHOTS` and give it its beats in
  `timeline.ts`, its camera in `shots.ts` and its pose in `acting.ts`. Cuts
  fall on the beat. After a change, film it and measure it against the rule on
  flashing pictures: the limit is 0.25 of the field (WCAG 2.3.1), and the
  launch stands at 0.13 to 0.19. Film it at 60 frames a second and from the
  start: at 30 its opening passed when it should not have. The measuring script
  needs Python and is not in the project.
- **A take of the launch's music.** Add a file to `src/launch/takes` and its id
  to `takes.ts`. `launch-takes.test.ts` holds it to the beat, the silence before
  the shot, how much may play at once, and what the human did not want.
- **A kind of legs.** Add the part to `parts.json` with a gait: `fly`,
  `hover`, `dart` or `slip` for one that flies, `quad`, `six` or `tracks` for
  one on the floor. Its flames are in `legJets.ts` and `thrusters.ts`. A scene
  also needs a stance for it if it is not a two-legged kind, in `STANCES` in
  `sceneSchemas.ts`.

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
- **Phase 11 (arrivals):** built, on the branch `wip/p11-shared`, and not yet on `main`. The plan is `docs/plans/phase-11.md`.

Phases 2b to 6 were built in one long unattended run: see
`docs/plans/roadmap.md`. Phase 7 began a second one, after five reviews of the
game: `docs/plans/roadmap-2.md` has the rest. None of it has been played by
a person yet. [playtest.md](playtest.md) lists what to try.

## Open questions and known issues

- **Nobody has seen or heard the arrivals.** The launch, the landings, the
  bosses' scenes and the sounds of thrusters, tracks and scenes were checked
  by tests, by pictures and by levels. Their frame rate is unknown, as they
  were drawn in software.
- **The launch's ride and the muzzle are lit low on purpose,** to keep under
  the rule on flashing pictures. The heavy build has the least room, 0.19
  against 0.25. Raising a light brings the flicker back, so film and measure it
  again.
- **A block of cover left out of a scene leaves its faint shade** on the
  floor, and in one Loom room a machine frame stands at the picture's edge.
  `scenes.coverNear` above 1 takes it out.
- **After a boss's end,** a blade's sweep shows again for the moment it has
  left to run, and a mech right against the boss can overlap it in the later
  break-up shot.
- **The setting named "Screen shake"** also calms the mech's sway and removes
  dash spins. The words for the walk ("WASD to walk", "Legs walk at") are old.
- **Files over about 300 lines:** `skeleton.ts`, `machine.ts`, `pictures.ts`,
  `enemyActor.ts`, `fightStage.ts`, `mechActor.ts` and `bodywork.ts`, as well
  as the dozen before.
- **A mech that stands still in a scene** has nothing of its own movement added
  to its pose: this was measured joint by joint. If a pose seems to
  move, suspect the body's own work (`rest` in `mechMotion.ts`) first.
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
