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

| Command                  | What it does                                                                                                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`            | Dev server at http://localhost:5173                                                                                                                                                                      |
| `npm test`               | Unit tests (Vitest). Add `-- --maxWorkers 2` to keep the load down                                                                                                                                       |
| `npm run test:e2e`       | Browser tests (Playwright). Builds first, then serves on port 4173                                                                                                                                       |
| `npm run lint`           | ESLint and the Prettier check                                                                                                                                                                            |
| `npm run format`         | Prettier, writing the fixes                                                                                                                                                                              |
| `npm run build`          | Production build into `dist/`                                                                                                                                                                            |
| `npm run balance`        | A bot plays 30 seeds with each build and prints how long all took. `RUNS=100` plays more, and `STRAIGHT=1` goes straight for the bosses                                                                  |
| `npm run balance:pilot`  | The Pilot, a test player that sees, waits and dodges as a person does, plays every fight or every boss at three levels of skill, and says how often it is hit and by what. See below                     |
| `npm run balance:fights` | The bot plays every fight many times, and prints a score for each: what the grades rest on. `ONLY=first-ram` plays that one                                                                              |
| `npm run balance:arms`   | What each slow arm deals in 20 seconds to one boss and to a crowd, in the Pilot's hands and a perfect script's, and the step after a press in which it first hurts. `ARMS=rail,pile` measures only those |

`npm run balance` also plays every layout of a fight, and says how long each takes.

The Pilot is in `tests/balance` (the files that begin with `pilot`, with `skills.ts`,
`seen.ts` and `hazards*.ts`). `PILOT_MODE`, `PILOT_BUILDS`, `PILOT_SKILLS`,
`PILOT_LEVELS`, `PILOT_SEEDS`, `PILOT_FIRST` and `PILOT_OUT` choose what it plays
and where the figures go. `bossDuel.ts`, `bossOrbit.ts` and `endings.ts` fight one
boss alone, walk round it, and look for fights that do not end. Teach the
Pilot each new attack, or its figures for it mean nothing. Since Phase 12 the
Pilot also works in the bay: `pilotParts.ts` fits the parts that gain most, strips
the rest and then spends scrap on upgrades, and `pilotMelee.ts` says how near it
fights with a blade. A mech with a gun and a blade fights from blade range out to
gun range. Its tables show stripped, upgraded and scrap left. Tables made before
that cannot be compared with those made after.

The pairs test is in `tests/unit`: `pairTable.ts` lists every strange part with
every other, with every upgrade and with every head, back part and coupling (about
1,500 pairs) and some whole machines at random, and `pairTrial.ts` plays one for a
minute, looking for a machine that cannot hurt or be hurt, a step that takes too long, and
numbers that are not numbers. `pairs-sample.test.ts` plays a few of them, chosen by
its `SEED` (12); change it to try others. All of them take about half an hour.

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

Twenty of the 63 parts are Veil-touched: six that were there from Phase 5, and
fourteen rarer ones (`strange: true` in `parts.json`) from Phase 12. Each gives the
build some exposure, which the bay then shows, and exposure brings phantoms: enemy
bullets that cannot hurt you, drawn as rings with a dark middle. Nothing in the game
marks the rarer ones as different.

In a run, the bay also does two things with scrap: Z (or Backspace, or the left
trigger) strips the part shown for scrap, and R and T (or `[` and `]`, or the two
bumpers) make its first or second upgrade for 10. Each needs a second press to be
sure. Only parts with no Veil touch have upgrades. A sandbox has no scrap.

The codex has a page for every part and enemy: one you have not fitted or
destroyed yet is a dark shape with no name.

The browser keeps the run in progress, the codex's counts, the settings and
the record of past runs, all under one key of its `localStorage` (`ironveil.save`).

URL options. Any that names a seed, a mode, a build or `continue` starts at once, without the title:

- `?debug=1` opens the debug panel. The backquote key toggles it. Every
  tuning value and content number is editable there, and "Copy changes"
  gives the edits as JSON. Its Build lists take a part by id, and an upgraded
  one as `part^upgrade` (`missile-rack^ripple`). "Give scrap" gives enough for one upgrade.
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
  `first-landing`, `hard-drop`, `burn`, `skid`, `pod`, `break-in`, `kick-off`, `anchor` or
  `roll`. `first-landing` is the only one drawn in a run's first room, and in no other.
- `?launch=N` fixes the draw of the launch's words and its odd moments by a
  seed. `?launchstep=N` makes each frame of the launch count for N
  milliseconds, so that a test or a film does not depend on the frame rate.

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
  `timeline.ts` lays its shots on one beat, `shots.ts` and `breechShots.ts` are
  the camera of each shot in the ship, `acting.ts` poses the mech, and
  `breech.ts`, `barrel.ts`, `ship.ts`, `tunnel.ts` and `sky.ts` are what it
  passes through. From the shot `out` on it is one fall, in `src/launch/fall`:
  `path.ts` (how far it has fallen), `body.ts` (how the mech moves), `shots.ts`
  (its cameras), `clouds.ts`, `burn.ts` and `air.ts` (the cloud and the burning
  air), and `town.ts`, `streets.ts`, `lots.ts`, `laying.ts`, `land.ts`,
  `landShader.ts` and `ground.ts` (the town it falls to, laid from one fixed
  seed). The mech stays in one place (`FALL_AT`) and the world comes up past it.
  The fall's distance from the mech comes from its reach and height (`USUAL`
  and `standOff` in `fall/shots.ts`). The last picture is the cut to the first
  landing, which is made ready under the launch's first frame
  (`src/stage/scenes/rehearsal.ts`). The flames are in
  `flames.ts`, in `jetsOf`. `draw.ts` chooses the words and an odd launch,
  `memory.ts` remembers what was heard, and `words.ts` and `radio.ts` say
  them. The words are in `src/data/launches.json`. How bright each shot is, as
  a share of the whole, is in `src/config/launchShotTuning.ts`, and `levels.ts`
  reads it.
- The launch's music is one piece, `src/launch/piece.ts`, which writes its notes
  for the launch's cues with `writing.ts` to help and plays them with the voices
  in `pieceVoices.ts`. `score.ts` holds it to the breath and the dark ring,
  `voicesLow.ts`, `voicesHard.ts` and `voicesHeld.ts` are the voices, and
  `desk.ts` is the mix. `launchAudio.ts` puts it and the effects on the clock.
  It goes on through the fall and is cut off by the landing's blow, which
  strikes the last stroke, and the run's music comes `launchMusic.comesMs`
  after.
- Doors: `src/sim/doors.ts`. `isLocked` is the one place that says whether a
  room is locked: from the step you enter it until its fight is won. The look
  is in `src/stage/doorBars.ts` and `doorBarForms.ts`, its times in
  `doorTimes.ts`, and the bars on the map in `src/game/runMap.ts`.
- Upgrades and scrap (Phase 12): `src/data/upgrades/*.json` (read by `upgrades.ts` and
  checked by `upgradeSchemas.ts`; `upgradeFiles.ts` lists the files) and `src/sim/madeParts.ts`,
  which says what an id such as `autocannon+twin^flakbelt` is made of. `src/sim/works.ts` is
  what the bay does besides fitting: strip, upgrade, and the refusals of each. `heaps.ts` is
  the Prospector's scrap on the floor and its assay. `tests/unit/upgradeGaps.ts` lists
  parts that lack upgrades and must stay empty.
- Parts that do something besides shoot: a core's and legs' `quirk` is in `quirks.ts`,
  `heatQuirks.ts`, `hitQuirks.ts` and `standQuirks.ts`, with what they remember in
  `frameState.ts` and their rates in `frameRates.ts`. A dash does more in `dashLand.ts`,
  `dashRam.ts`, `dashSpring.ts`, `skate.ts`, `smoke.ts` and `fold.ts`. How hard you hit,
  for every arm, is `hitScale.ts`. Everything that moves your mech is `moveMech.ts`, which
  comes first in a step. A bullet's extra abilities (bounce, burst, eat, return, burn,
  seek, orbit, begin elsewhere) are `bounce.ts`, `bursts.ts`, `eat.ts`, `comeBack.ts`,
  `burn.ts`, `hunters.ts`, `orbits.ts` and `bulletTraits.ts`.
- **The press is the shot** (1 Jan 2027). Nothing you own waits for the trigger to come up:
  `weapon.ts` fires an arm in the step you press, keeps a press made too soon for
  `arms.pressMs` or `arms.pressShare` of the arm's beat (`isKept`), and goes on at the arm's
  `fireRate`. One that is not kept counts in `tally.dryPresses`, which the dry click and the
  arm's twitch go by. There is no charge in the schemas, and `tests/unit/press.test.ts` tries
  every part, upgrade and coupling with a press of one step, and every slow arm with clicks at
  many paces: none may do better than holding, and none much worse. A slow arm has a `ready`
  in its data: a sound, and how long before it is ready that is heard. Anything that says an
  arm is ready asks `readyShare` or `waitOf` with `lockLeft` (`heat.ts`), so that none does
  while heat has it locked: the ring where you aim (`src/stage/aimMarks.ts`), the barrel's
  light and the muzzle's ring (`readyMarks.ts`). The mech's lean goes by `recoil.spent*`, and
  a pile driver's ram and the turned shoulders by the arm's own reload (`meleePose.ts`).
- **Beams.** A pattern with a `ray` is no bullet: it is there at once, from the barrel to the
  first wall, `bulletRadius` to each side. `rays.ts` makes them, `beams.ts` moves them with the
  mech that holds them and strikes, `src/stage/beamMarks.ts` draws them, and `beamTuning.ts`
  is their look. One turns `arms.beamTurnDeg` at most from how it was fired, and hurts what is
  behind the first thing it strikes by `ray.behind`. Anything that fires patterns can fire one (a second mech, a drone, an
  echo), as long as its `Sky` has a `deck`. A bank's wide beams are of the same kind.
- Melee (Phase 12): `guard.ts` (the armour melee arms give) and `stagger.ts`; each arm in a
  file of its own (`ball.ts` with `ballFlight.ts` and `ballWeights.ts`, `saw.ts`, `pile.ts`, `hook.ts`, `maul.ts`, `rush.ts`, with
  `blows.ts`, `haul.ts` and `tether.ts`); `meleeHit.ts` is what every blow does besides
  its damage. The shapes are in `src/data/meleeSchemas.ts`.
- Heads and backs for a kind of arm: `families.ts` in data names the seven families;
  `armed.ts` works out what the head and back make of your arms in a step, `gear.ts` and
  `gearStep.ts` hold what they remember, and each rule has a file (`rack.ts`, `bank.ts`,
  `cradle.ts`, `paint.ts`, `weakSpot.ts`, `pyrometer.ts`, `riposte.ts`, `discus.ts`, `lift.ts`).
  `couplings.ts` says which pairs hold and lays their fields over the parts, and
  `together.ts` which parts go together, for the lean of the offers and the bay's words.
  The data is `src/data/couplings.json`, read by `couplings.ts` and `couplingSchemas.ts`.
- The rarer Veil-touched parts: their data is in `parts.json` and `strangeSchemas.ts`,
  `headSchemas.ts` and `backSchemas.ts`; what each keeps is on the mech in `strange.ts`;
  `strangeSteps.ts` puts each in its place in a step. One file each for `drift.ts`, `fold.ts`,
  `orbits.ts`, `sinks.ts`, `hands.ts`, `intake.ts`, `doubles.ts`, `exchange.ts`, `relief.ts`,
  `stillness.ts` and `sidePace.ts`. A core says what each slot takes in its `takes`
  (`slots.ts`, and `slotKinds` in `build.ts`, which every rule that asks what fits goes by).
- Phase 12 in the picture: `src/stage/partsShow.ts` draws what your parts show outside the
  mech and hides it in a scene; `mechGoing.ts` moves a mech, yours and each second one;
  `mechRise.ts` raises it for a jump or a lift; `guardMarks.ts`, `meleeMarks.ts`, `armMarks.ts`,
  `frameMarks.ts`, `legMarks.ts`, `dashMarks.ts`, `familyMarks.ts`, `burnGlow.ts` and
  `strangeLooks.ts` are the marks, all in your bullet colour. The models are `src/models/meleeForms.ts`,
  `familyForms.ts`, `strangeForms.ts` and `joints.ts`. `src/bay/worksInfo.ts` and `worksView.ts`
  say what strip and upgrades cost, `pairsInfo.ts` and `pairsView.ts` what goes with what, and
  `bayFit.ts` measures a mech for the bay's camera. The codex shows both upgrades of each part
  and the couplings you have found (`codexModel.ts`), and `codexReader.ts` reads a long page by keys.
- A gun has four places: left, right, neck and rack (`GUN_PLACES` in `src/models/motion.ts`,
  `GUN_SLOT` in `src/stage/wear.ts`). `Mech.packs` holds the back parts wherever they are worn,
  as a core may give an arm's place to a back part. `isBare` in `src/stage/moment.ts` says that a
  scene has the mech, and then partsShow hides the second mech and all that your parts have
  thrown out, bringing them back as the scene ends. A new arm that has no line of fire must
  not count as one that kicks the body: see `hasLine` in `src/stage/gunHold.ts`.
- **The order of a step** (`src/sim/world.ts`): everything that moves your mech comes first
  (`moveMech.ts`: ram crates, lift before walk, haul, kick, standing still, skate, fire on
  the floor, decoys, smoke, spray), so that every shot leaves from where the mech is drawn.
  Then the enemy side's pace, the rarer parts' movement, shells in the air, echoes, back parts,
  snap heat, arms and the overheat burst. Then enemies, strikes, enemy fire, and what the
  kills set off. **The order of a hit taken:** aegis, the weighing-down of a heavy hit, guard,
  then pips. Against enemy bullets: shields, grinding blades, back parts, guard. Nothing you
  do acts while you are down or lifted.
- **Saves.** `RUN_VERSION` is 12: a room's saved state holds its scrap heaps and whether its
  assay is spent. A saved run from before is dropped, and the record is kept. Every strange part
  has been saved and taken up again in the middle of what it does, and the fingerprint of the
  saved shape is in `tests/unit/save.test.ts`: change it only with the shape. A change to the
  parts that is known to leave the rest as it was can be put right in the runs saved before it
  (`src/save/olderRuns.ts`, by the fingerprint of their content): a run of the game as it was
  online on 1 Jan 2027 is taken up that way, without the charge that was in it. Empty that
  list whenever `RUN_VERSION` goes up.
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
  moment), `/dev/launch.html` (any moment of the launch), `/dev/arms.html` (an arm
  and its upgrade at work) and `/dev/gear.html` (any of your parts at work). They are not
  in the build.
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
  A shot can have its own `six` values for six legs, and `four`, `tracks` and
  `reversed` likewise. `first: true` makes a landing the one of a run's first
  room. `like` names the landing it may not follow. `blow: true` on a shot lets it
  be under 1.4 s (none is). The file's top-level `long` lists the weapon forms so
  long or tall that a close shot would cut them off, and a shot's `long` way is
  used when either hand holds one (two of first-landing's shots stand farther
  back for them); a way made for a stance still comes before it. A scene's
  `matte` (0 to 1) dulls every plate while it is seen from near and fades out
  on the way home, so that a turning plate does not flash (first-landing has
  0.6). `dull()` in `src/models/skinShader.ts` does it, for the launch's `shine`
  levels and for the fight's scenes, and it also makes the veins of veiled parts
  fainter. `/dev/scenes.html?joins=1` shows a scene as it is right after the
  launch's cut. `scene-pace.test.ts` holds every scene to the least look (1.4 s),
  the least way home (1.2 s) and the time the words need.
- **The words.** `src/ui/wordsRule.ts` (`wordMs` and `wordPx`) gives every
  word that comes and goes its time and size, and its plate, from the `words`
  tuning group; `/dev/words.html` shows the launch's. The Text setting writes
  `words.scale`. The HUD's own rows, the bay and the menus keep their sizes
  (`hud.labelSize`, `hud.labelLeast`). In a fight the lines at the foot keep
  clear of the notes of lost parts (`RunHud.taken`, in `src/game/runHud.ts`),
  and a sector's name keeps under the boss's bar (`bannerFoot` in
  `src/game/hudLayout.ts`). Your scrap is `scrapNote.ts`, on a plate under the
  map.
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
  `timeline.ts`, its camera in `breechShots.ts`, `shots.ts` or `fall/shots.ts`
  and its pose in `acting.ts` or `fall/body.ts`. Cuts fall on the beat. After a
  change, film it and measure it against the rule on flashing pictures: the
  limit is 0.25 of the field (WCAG 2.3.1), and the launch stands at up to 0.193.
  Film it at 60 frames a second, from the very start, and at 960 wide or more:
  a small picture hides the flicker, and at 30 frames its opening passed when it
  should not have. The measuring script needs Python and is not in the project.
- **The launch's music.** Change `piece.ts`. `launch-piece.test.ts` holds it to
  the beat, the silence before the shot, how much may play at once, and what
  the human did not want.
- **A kind of legs.** Add the part to `parts.json` with a gait: `fly`,
  `hover`, `dart` or `slip` for one that flies, `quad`, `six` or `tracks` for
  one on the floor. Its flames are in `legJets.ts` and `thrusters.ts`. A scene
  also needs a stance for it if it is not a two-legged kind, in `STANCES` in
  `sceneSchemas.ts`.

## Adding to the parts

Parts, upgrades and couplings are data, and most new ones need no code. The data is
checked when the game loads, and a field with a wrong name fails there. Every number
in it shows in the debug panel.

- **An upgrade.** Add an entry to the file in `src/data/upgrades` that suits the part
  (`cores`, `legs`, `guns`, `other-arms`, `melee`, `heads` or `backs`). It has an `id`
  (lower-case letters only, and unique across all the files, as `part^id` is the made
  part's id), the plain `part` it is for, a `name` (at most 18 characters) and a `line`
  (at most 90, shown in the bay and the codex, and its numbers must be true). `set` lays
  fields over the part, as deep as they go, and a null takes one away. `pattern` does the
  same to the pattern the part fires. It may not set the tier or what a slot takes. The
  made part must pass the same schema as any part, and `readUpgrades` refuses a part with
  more than two or one that is Veil-touched. To try one: `/dev/gear.html?leftArm=autocannon^flakbelt`,
  or `?with.legs={"dash":{"springs":2}}` for an ability no part has yet.
  `every-upgrade.test.ts` makes every one, and a part's own test file (`upgraded-*.test.ts`)
  says what it does. If it needs an ability no field gives, add the field to the schema that
  fits (`armSchemas`, `patternSchemas`, `dashSchemas`, `quirkSchemas`, `headSchemas`,
  `backSchemas` or `meleeSchemas`), what it does in `src/sim`, a mark in `src/stage` in your
  bullet colour, and a test.
- **A part that may have upgrades.** A part that is not Veil-touched needs two. The list of
  those that lack them, `STILL_LACKING` in `tests/unit/upgradeGaps.ts`, must stay empty.
- **A coupling.** Add an entry to `src/data/couplings.json`: an `id`, a `name`, a `line` (at
  most 110) and two sides. A side is one of `part` (a plain part, or anything made of it),
  `family` (any arm of that kind) or `bursts: true` (any part whose shots burst), and `set`,
  the fields laid over each while both are fitted and working. One side at least must set
  something. `readCouplings` checks that every part a side may be still makes a whole part,
  and leaves nothing to a default. If it needs behaviour, give the field a place in
  `pairSchemas.ts`, which only a coupling may set. The bay and the codex find it by the two
  parts. They say nothing of how many there are, and the bay tells of one only once you
  hold it.
- **A strange part.** Add it to `parts.json` with `tier: veil`, `strange: true` and an
  `exposure` from 2 to 4 (`loot.strangeShare` and the Veil columns of `loot.json` say how
  often it comes up), and add its id to `STRANGE` in `tests/unit/pairTable.ts` so that
  the pairs test tries it. A part built of the abilities that exist needs data only. A new
  ability is a field (`strangeSchemas.ts`, or the arm's, head's or back's schema), what it
  keeps on the mech in `src/sim/strange.ts` (so that a run is saved with it), its rule in a
  file of its own that `strangeSteps.ts` calls from the place in the step where it belongs,
  its drawing in `src/stage` and `src/models/forms`, and a test that a run with it is
  replayed and saved in the middle of what it does. Whatever a part leaves outside the
  mech must go through `src/stage/partsShow.ts`, so that a scene can hide it. A part that
  changes what a slot takes does so as the core's `takes`: never ask for a slot's kind
  without going through the core. A part says nothing in the game of being rarer, and its
  codex page must say only what its card does.
- **A blade, or any melee arm.** An arm with `family: melee` and a `sweep` is a blade, as
  the Arc blade is: radius, arc and damage in data, a `model.form` from `FORM_IDS` in
  `src/data/modelIds.ts` and a shape for it in `src/models`, and a `sound`. The other uses
  (`ball`, `saw`, `pile`, `hook`, `maul`, `hand`) have their own fields in `meleeSchemas.ts`
  and `armSchemas.ts`, and their rules in `src/sim`. What every melee hit does besides damage
  (guard and stagger) is in `meleeHit.ts`, so a new one gets both by calling it. Guard and
  stagger are `guard.*` and `stagger.ms` in the panel. An arm with no line of fire
  (a blade, a shield, a hand, or one that finds its own targets) is held on no line by the
  body and gives it no recoil: `hasLine` in `src/stage/gunHold.ts` says which, and a new
  kind must be added to it, or the body will kick for what is not a shot.
- **Any new arm.** It needs a `family` (`gun`, `beam`, `missile`, `shell`, `melee`, `drone`
  or `shield`), as heads, backs and couplings choose arms by it. Whatever it does to an
  enemy must multiply by `hitScale` exactly once, and `tests/unit/hit-scale.test.ts`
  checks that. The exceptions are fire left on the floor, enemy bullets turned or given
  back, and shares of a hit already scaled. Parts are drawn without passing through each
  other: `models-clear.test.ts` tries every pair, and a back part needs nozzles (the
  missile rack has muzzles instead). The balance pilot reads a part's worth from its
  numbers (`pilotWorth.ts`), so a new one needs no code there.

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
- **Phase 11 (arrivals):** built. The plan is `docs/plans/phase-11.md`.
- **Phase 12 (strange machines):** built, and joined with Phase 11 on `wip/p12-join`.
  The plan is `docs/plans/phase-12.md`, with its "As built" at the end. `RUN_VERSION` is 12.

Phases 2b to 6 were built in one long unattended run: see
`docs/plans/roadmap.md`. Phase 7 began a second one, after five reviews of the
game: `docs/plans/roadmap-2.md` has the rest. None of it has been played by
a person yet. [playtest.md](playtest.md) lists what to try.

## Open questions and known issues

- **Nobody has played or heard Phase 12.** The 86 upgrades, scrap, guard, the melee
  arms, the couplings and the fourteen rarer Veil-touched parts were checked by tests,
  by a pilot that plays, and by pictures. Nothing was judged for feel, sound or frame
  rate, and no new sound was heard. `stress.spec` is over its 8 ms on this machine,
  on the commit before as well, so it needs a run on a quiet machine or on GitHub.
- **Scrap has little to buy late in a run.** In runs the pilot won, the median left
  was about 35 (1 to 75) after 5 or 6 upgrades, as each worn part takes one. What the
  rest is for is open.
- **Some of Phase 12 was seen in one place only.** Odd builds were pictured in a landing
  once, the hard drop; in a rolling landing some weapons still turn sharply in the one frame
  of the impact; the Leap upgrade was not seen at its moment; and a second mech's Shock
  maul shows no warning before its ring. A mech carried by its own speed can drift back
  through a door it has just used.
- **Nobody has seen or heard the arrivals.** The launch, the landings, the
  bosses' scenes and the sounds of thrusters, tracks and scenes were checked
  by tests, by pictures and by levels. Their frame rate is unknown, as they
  were drawn in software.
- **The launch is lit low on purpose,** to keep under the rule on flashing
  pictures. Raising a light brings the flicker back, so film and measure it
  again, and with odd builds, not only the starting ones. At 480 by 270, seed 1,
  from 11.4 s to the end, the start build stood at 0.148 and 14 odd builds at 0.174
  to 0.434 (slip legs the worst; 10 were over 0.25). There were four causes: the
  muzzle's glow crossing the picture as the camera turned, back parts glowing hot,
  polished plates glinting as they turned, and wide mechs filling the cut to the
  pose. Then all of them were at most 0.155, before the pose was replaced by the fall.
  The slip build is the worst, so measure it first. The launch's
  camera stands off by how far the mech's limbs reach (`Rider.reachIn`). Each
  shot has a `shine` level (`launchShotTuning.ts`), and `dull()` in
  `src/models/skinShader.ts` dulls every skin's polish while it is drawn and puts it
  back after, so the bay and the codex keep theirs. The 14 builds were made by scripts
  that are not in the project: make each kind of legs and each strange part into
  one. With the fall (960 wide, 60 a second) the slip build was 0.166 in its worst
  stretch, six legs with long arms 0.172 over the whole launch and landing, tracks
  0.098 going over the edge (0.270 before it was dulled there) and mauls 0.184; the
  start build's whole launch was at most 0.185 at 640 by 360. Light in the fall
  is also low on purpose: the close looks (`launchEyes`, `launchClamps`), the
  lamps of the town, and the heavy build at the brake, which has the least room.
  Small pictures and four-legged builds flicker more than the start build at
  full size, so measure each from the very start and at both sizes. The rounds of a
  jet glare as the mech turns, so under the cloud the light comes from the sky.
- **A block of cover left out of a scene leaves its faint shade** on the
  floor, and in one Loom room a machine frame stands at the picture's edge.
  `scenes.coverNear` above 1 takes it out.
- **After a boss's end,** a blade's sweep shows again for the moment it has
  left to run, and a mech right against the boss can overlap it in the later
  break-up shot.
- **The setting named "Screen shake"** also calms the mech's sway and removes
  dash spins. The words for the walk ("WASD to walk", "Legs walk at") are old.
- **Files over about 300 lines:** `fightStage.ts`, `bodywork.ts`, `run.ts`,
  `player.ts` and `world.ts`, `torso.ts`, `weaponRight.ts`, `shots.ts` and `codexModel.ts`
  by a few lines, and `machine.ts`, `pictures.ts`, `scars.ts`, `bayView.ts`, `bayInfo.ts`,
  `controls.ts`, `testHook.ts`, `map.ts` and `enemy.ts`, with `main.ts`, `GameScene.ts` and
  `tuning.ts`, by more. `enemyActor.ts` has been split.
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
