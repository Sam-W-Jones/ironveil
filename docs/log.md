# Progress log

One entry per task, newest first: when, the commit, what it did and what
the checks said. The reasons behind each choice are in
[decisions.md](decisions.md), and how to work on the project is in
[dev-handover.md](dev-handover.md). Test counts and frame rates were
recorded from Phase 2 task 7 onwards. A task's own row cannot name the
commit it is in, so the newest row says "latest" until the next task fills
in its hash.

The frame rate is from `frame-rate.spec.ts`: 2,000 enemy bullets on an
NVIDIA RTX 3060, where the check needs at least 59 fps with no more than
1% of frames late. "Work" is the game's own update and draw time per frame
in that run. From task 11 on, the software-drawing CI check's numbers on
this machine are given too.

## The press is the shot

Asked for by the human after playing: "the charge weapons feel AWFUL to play. I don't think we should have hold-release weapons, they should be slow-firing beams instead, or similar". Built on `wip/press` from `a350e53`, the live game. Nothing here has been played or heard by a person, and the frame rate was never judged: this machine draws WebGL in software.

| Date       | Commit    | Task                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2 Jan 2027 | latest    | The write-up of the mends.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2 Jan 2027 | `d5dab90` | **The wait of a slow arm is seen where you look:** a ring round the aim point closes over it, the barrel fills with light, and the arm is held back until then. None of it while heat has the arms locked. A press too soon clicks. A ram that hits throws chips and one that misses is only a thin streak, a maul scorches the floor, and the shoulders wind up behind both. A blow never threw its sparks on a 60 Hz screen: it does now. |
| 2 Jan 2027 | `96e932c` | **What an attack on this found in the rules, mended.** A click for each shot fills a bank as holding does, a press is kept for more than half of an arm's wait, a beam does not gain from a whipped aim, and the rack and Long edge not from taps. The Slingshot goes by how you steer, the Orrery fires at your aim from the first press, and the Pile driver reaches a quarter farther.                                                   |
| 2 Jan 2027 | `797b68f` | The write-up of this.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2 Jan 2027 | `2d7a9e8` | The browser specs press in place of holding and letting go.                                                                                                                                                                                                                                                                                                                                                                                 |
| 2 Jan 2027 | `dd5948d` | `npm run balance:arms`: what each slow arm deals and how soon a press hurts.                                                                                                                                                                                                                                                                                                                                                                |
| 2 Jan 2027 | `fda29a4` | A run saved by the live game is taken up without the charge that was in it.                                                                                                                                                                                                                                                                                                                                                                 |
| 2 Jan 2027 | `ee51331` | **Nothing of yours waits for the trigger to come up.** The Charge lance is a Rail rifle, whose beam is there at once. Its upgrades and Long edge, the capacitor bank and its two, the Pile driver, Counterweight, the Wrecking ball, Pendulum, Painted, the Orrery and the Shock maul all act on the press and go on at a beat of their own. Charging by holding is gone from the code and the schemas.                                     |

What each deals in 20 seconds to one boss and to a crowd, and the heat it makes, before and after: in the hands of a script that stands where it is best, then of the balance pilot. Last, the step after a press of one step in which it first hurts something: the press itself is step 1. (`npm run balance:arms`; the left figure of each is the same script on `a350e53`.)

| Arm                     | Boss       | Crowd       | Heat       | Pilot, boss | Pilot, crowd | Step it first hurts |
| ----------------------- | ---------- | ----------- | ---------- | ----------- | ------------ | ------------------- |
| Rail rifle              | 168 → 176  | 168 → 387   | 366 → 380  | 120 → 174   | 153 → 336    | never → 1           |
| Thunderhead             | 216 → 242  | 336 → 242   | 366 → 380  | 102 → 253   | 129 → 307    | never → 1           |
| Quickdraw, with no dash | 126 → 136  | 126 → 299   | 276 → 295  | 104 → 136   | 115 → 270    | never → 1           |
| Two rail rifles         | 336 → 352  | 336 → 774   | 732 → 760  | 267 → 340   | 308 → 624    | never → 1           |
| Long edge               | 384 → 384  | 1152 → 1152 | 366 → 486  | 131 → 261   | 503 → 1481   | never → 1           |
| Pile driver             | 220 → 216  | 220 → 216   | 244 → 238  | 213 → 207   | 233 → 219    | never → 1           |
| Throughwall             | 220 → 216  | 440 → 432   | 246 → 240  | 210 → 216   | 345 → 371    | never → 1           |
| Wrecking ball           | 387 → 397  | 892 → 1032  | 69 → 82    | 196 → 515   | 1345 → 1312  | never → 1           |
| Two weights             | 1200 → 552 | 1891 → 1680 | 33 → 61    | 405 → 723   | 2683 → 2349  | 1 → 1               |
| Demolition              | 467 → 507  | 1068 → 1299 | 93 → 130   | 196 → 460   | 1391 → 1745  | never → 1           |
| Pendulum                | 268 → 404  | 1070 → 977  | 136 → 102  | 269 → 767   | 1644 → 1934  | never → 1           |
| Shock maul              | 209 → 209  | 1045 → 1045 | 461 → 461  | 209 → 209   | 1048 → 985   | 32 → 7              |
| Painted                 | 2400 → 160 | 2400 → 160  | 1445 → 126 | 0 → 157     | 58 → 474     | 12 → 11             |
| Painted and a rack      | 2580 → 224 | 2650 → 224  | 964 → 131  | 0 → 221     | 60 → 493     | 16 → 15             |
| Orrery                  | 718 → 648  | 1658 → 1666 | 365 → 365  | 153 → 142   | 705 → 577    | 2 → 2               |
| Bank and beam cutter    | 287 → 364  | 860 → 1093  | 346 → 377  | 0 → 360     | 205 → 1297   | 2 → 5               |
| Bank and rail rifle     | 420 → 324  | 1260 → 915  | 338 → 232  | 0 → 322     | 142 → 1290   | 2 → 1               |
| Overcharge              | 287 → 248  | 1947 → 2227 | 346 → 377  | 165 → 244   | 1381 → 1707  | 2 → 5               |
| Split                   | 287 → 364  | 382 → 625   | 346 → 377  | 0 → 360     | 238 → 1115   | 2 → 5               |
| Breaker, both arms      | 354 → 402  | 385 → 625   | 668 → 729  | 307 → 292   | 317 → 427    | 7 → 1               |

- The crowd stands in a line for the rifle. What is behind the first takes 0.6 of the damage, so three of them take 2.2 times what one boss does. Painted's crowd is for a script that aims at one of them only.
- Painted's and Two weights' old figures came from tapping the trigger, which no longer pays (see decisions.md).

What the checks said, at `d5dab90`:

- The whole unit suite passed: 256 files, 8,825 tests. `tsc`, lint and the build were clean. A run of it just before found four faults in the mends, and each was mended and no test loosened: a description too long for the bay, the list of what is in a saved run, and two where the Pile driver struck for 16 in place of 12. That ended a large target sooner than any arm may, so it is its reach alone that has grown.
- Browser specs that passed: weapon, weapons, melee, backs, arsenal, pairs, strange, scars, abilities, build, presets, budget, sound, dash, panel, works, refit, codex and saves. There is no spec named charge.
- Flashing, at 60 pictures a second (the limit is 0.25 of the field, and our line 0.20): two rail rifles with a bank 0.067, a maul with a Pile driver 0.011, Overcharge 0.109. No red. Painted was 0.230, with the aim thrown between three enemies every 150 ms: it is the edges of its marks as the view sways, and the brightness of the whole picture hardly changes (0.028 to 0.031). It is over our line and under the limit, and was left.
- Each thing was looked at in stills, the ring at the aim with one slow arm and with two.

Not done:

- The melee arms only have a motion that fits their new beat. Their weight, which the human asked for as well, is a task of its own.
- No whole run was balanced again. The Breaker, who starts with the rifle, deals 1.6 times as much to a crowd as before in a script's hands, and 1.35 times in the pilot's. Held without a pause it is locked by heat for a third of the time, as every mech with a gun in each hand is (see decisions.md).
- The Rip saw deals 1.4 times as much when its trigger is let go and pressed every other step, 30 times a second, as in the live game. No hand does that, and it was left.

## More power

| Date       | Commit | Task                                                                                                                      |
| ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1 Jan 2027 | latest | Every core supplies 4 more power (Fission 10 to 14), as new parts too often could not be fitted. Data and its tests only. |

## The fall, the first landing and the words

Asked for by the human as a change to Phase 11's launch: a fall to the ground in place of the held pose, a superhero landing as the first room of every run, larger words that stay up longer, and slower scenes. Built on three branches (the fall, the landing, the words) from `bc100d9`, joined, filmed and mended twice, then joined with Phase 12 on `wip/p12-join`. Nothing here has been played or heard by a person, and the frame rate was never judged: this machine draws WebGL in software. The full stress spec had no green run here (see below).

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Jan 2027  | latest    | The write-up of this.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 1 Jan 2027  | `7fa7c02` | Plates dulled as it goes over the edge, as the rounds of a track flashed in the sun (`launchOver.shine` 0).                                                                                                                                                                                                                                                                                                                                                                                                |
| 1 Jan 2027  | `18b8ec0` | **Joined with Phase 12.** The mends made for shots that are gone were dropped, and those for light, shine, flames, framing and the floor were carried to the new shots by looking. The fall stands farther off for a wide mech or long arms, and first-landing has a pose for every kind of legs: blades, mauls and long guns lie along the floor by the planted hand. Plates and the veins of veiled parts are dulled (`matte`). Scrap and the notes of lost parts are on plates, and `hud.rowGap` is 19. |
| 1 Jan 2027  | `babc9f0` | **Mends after a film of the whole launch** was looked at by two viewers (`adbab38`, `d6deed9`, `de5fa44`, `babc9f0`). The landing always shows knee, fist and face and is held longer. The fall gains speed all the way down. A town, with streets, a river and a railway, to fall to. The pass and the way out are longer, and words are 80 ms a letter. A scene that could fail to end on a slow machine ends. Flicker in the heavy build's rise, the burning air and the clamps' lamp was mended.       |
| 31 Dec 2026 | `453865c` | **The fall and the landing joined** (`ef2305a`, `036f72f`, `0e48247`, `f13cb9f`, `7fa7b4d`, `453865c`): one cut on the beat, one piece of music, and the room made ready in the launch's first frame. Two flickers in the fall (0.243 and 0.219 of the field) were mended.                                                                                                                                                                                                                                 |
| 31 Dec 2026 | `e0af8a8` | **Words:** one rule for how long and how large, a plate under each, and a Text setting (`0376622`, `c0530d6`, `e0af8a8`).                                                                                                                                                                                                                                                                                                                                                                                  |
| 31 Dec 2026 | `a57753d` | **The first landing,** one knee and one fist, and slower scenes (`ce395b5` to `a57753d`). Boss scenes and the older landings had never been measured for flashing, and several were over the rule; all are under 0.20 of the field now. A crate seen edge on no longer turns a frame white.                                                                                                                                                                                                                |
| 31 Dec 2026 | `f78c5b5` | **The fall** in place of the pose (`48a7ea6`, `cd778b1`, `f973bc6`, `6b00f58`, `f78c5b5`): over the edge, down through burning air and cloud, out under it over a lit town, and a cut about 7 units above the ground. The looks in the breech are longer.                                                                                                                                                                                                                                                  |

What the checks said, at `7fa7c02`:

- The unit suite passed at the merge commit: 253 files, 8,445 tests. The one value changed after it (the shine going over the edge) was checked with the launch and tuning tests only. `tsc`, lint and the build were clean.
- Browser specs that passed on the final build: launch, scenes, boss-scenes, run, menus, refit, refit-mods, strange, melee, legs, saves, music, picture, and also works, pairs, salvage and doors. `sound` passed 4 of 5: the thrusters and heavy feet test timed out once waiting for a step from six legs, then passed 3 of 3 alone, and the cause was not found. `controller`'s first test fails now and then, as the dash is not seen after the press: 3 of 5 runs here, and 1 of 4 on `wip/p12-join` before the merge.
- `stress` failed its 8 ms budget, with 12 to 14 builders running on 4 cores. Mean work a frame, three rounds: this commit 13.8, 13.1, 11.7 ms; `wip/p12-join` before the merge 15.0, 14.9, 14.9; `wip/p11-fall` 11.9, 10.9, 14.6. It needs a run alone, or GitHub's.
- Flashing (960 wide, 60 a second, our line 0.20, the limit 0.25): slip legs 0.237 in the rails shot before the mend and 0.166 after; six legs with long arms 0.172 over the whole launch and landing; tracks 0.270 going over the edge before the mend and 0.098 after (rails 0.143); mauls 0.171 in the fall and landing and 0.184 in the rails. No other stretch was over 0.20, and red was at most 0.154.
- Words, measured in the running game: no text lies over another and none is off the view, at 960 by 540 and 1280 by 720, Normal and Large, in eight states each at HUD size 100%. Three runs were repeated after the last HUD changes (960 by 540 Normal and Large, and 1280 by 720 Large at 150%); 1280 by 720 at 100% was not.
- The fall and the landing were looked at for twelve builds, in strips 100 ms apart. Nothing was seen through the floor, out of the picture, floating or snapping once the blow's dust had settled.
- `leak.sh` printed nine lines, two plain comments about the sound going on into the landing and vector `.clone()` and `.normalize()` calls.

Not done:

- After the last two mends only the changed stretches were filmed again. Tracks and mauls were filmed from the muzzle on, plus the rails shot, so the breech before it was not measured for them.
- With a heavy shield in each hand on six legs, the planted hand goes about 0.9 of a model unit into the floor for a few frames at the blow. It is inside the dust and could not be seen in the pictures.
- At HUD size 150% a door sign's words lie over the prompt for a moment while the sign slides out of its way. It does not happen at 100%.
- The light build's planted hand stands about 0.4 of a model unit off the floor in the landing, over the 0.3 asked.
- The uneven controller dash test and the sound test's missing step were not looked into further.
- The fall's flashing was measured for some builds and seeds only, and not for the low picture quality, which draws neither the smear nor the held picture.

## Phase 12: strange machines

Built by five helpers side by side on their own branches (arms, melee arms, strange parts, cores and legs, parts that go together), looked at again by two more, joined, gone over by three reviewers and mended, then joined with Phase 11 and mended once more. Nothing here has been played or heard by a person, and the frame rate was never judged: this machine draws WebGL in software.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 31 Dec 2026 | `f80b0e4` | The write-up of this phase.                                                                                                                                                                                                                                                                                                                                                                        |
| 31 Dec 2026 | `649f02b` | **The last mends** (`0eff22b` to `649f02b`): 16 findings of a review of the joined whole. The launch no longer flashes with odd builds (10 of 14 were over 0.25 of the field, and all are now at 0.155 or under). The bay's camera stands off for a wide mech. A boss's end, a door and a hand away from the mech are mended. The balance pilot strips, upgrades and strikes. `RUN_VERSION` is 12. |
| 31 Dec 2026 | `5a39377` | **Joined with Phase 11** (`bfe3131`, then `9923315`, `010818f`, `5a39377`). Guns have four places (left, right, neck, rack) and every new part is posed in landings, scenes and the launch. One bad pixel can no longer light the whole picture, and Cold snap shows nothing to a mech that could not fire its volley.                                                                             |
| 31 Dec 2026 | `ed00798` | The arms' and cores' upgrades as they look in play, joined (`95c2d9a`, `dd900e0`): every upgrade has a mark of its own, burning enemies glow, Cold snap was changed to the plan's words, and a jump is drawn 80 px up.                                                                                                                                                                             |
| 31 Dec 2026 | `12c5485` | **Mends of three reviews** (`06be3dc`, `b30da04`, `7f0f850`, `00862cd`, `a7e87f4`, `12c5485`): two crashes (the Twain with a scanner head, and Riposte), a pair hurt twice, Cross-cut and scrap re-tuned, guard given a HUD row, long codex pages readable by keys, the bay's words kept off the mech.                                                                                             |
| 31 Dec 2026 | `a6140e9` | **The last seven couplings** (Reel in, Hard frost, Pendulum, Through-wall, Collapse, Blunderbuss, Relief), and **the pairs test** (`d74002d`): every pair of parts, and 400 whole machines, a minute of play each. One fault, guided bullets that never ended, and it is mended.                                                                                                                   |
| 31 Dec 2026 | `8314d1d` | The five branches joined, one after another: arms (`e13e3ab`), melee (`a8d7d88`), strange parts (`4ae06de`), cores and legs (`8055785`) and parts that go together (`8314d1d`). Eight mechs of every builder's parts are replayed and saved in the middle of a fight.                                                                                                                              |
| 31 Dec 2026 | `16f37d5` | **Upgrades for the cores and legs:** 22, with marks in your bullet colour (`54ccf3f`).                                                                                                                                                                                                                                                                                                             |
| 31 Dec 2026 | `110d164` | **Fourteen rarer Veil-touched parts,** each with its own rule, look and sound, and a core that says what each slot takes (`588a6cc`). Every upgrade and every one of these is played through a fight, a boss and a save (`46d3d17`).                                                                                                                                                               |
| 30 Dec 2026 | `9133132` | **Guard and five melee arms,** and the Rush pack. Set by the pilot (`5870a67`) so that a melee build lives about as long as a gun build.                                                                                                                                                                                                                                                           |
| 30 Dec 2026 | `3f156d8` | **Heads and backs for a kind of arm, and the first seven couplings.** The bay names what goes with your build, names the pairs you find, and the offers lean toward them (`8e895cf`).                                                                                                                                                                                                              |
| 30 Dec 2026 | `3550f1f` | **Upgrades for the arms:** 18 for nine arms, and the abilities they need (`0449b28` was the first, the autocannon's).                                                                                                                                                                                                                                                                              |
| 30 Dec 2026 | `22d9fd5` | Scrap and upgrades in the refit bay and the codex. Strip parts for scrap in the bay (`a5fef10`).                                                                                                                                                                                                                                                                                                   |
| 30 Dec 2026 | `5535320` | Upgrades are read from data, and an upgraded part is made when it is asked for.                                                                                                                                                                                                                                                                                                                    |

What was built:

- **Upgrades.** 86, two for each of the 43 parts that are not Veil-touched: 5 cores, 6 legs, 15 arms, 8 heads, 9 backs. They are data in `src/data/upgrades`. An upgraded part is `part^upgrade`, and is made whole from the plain part when asked for. In a run, the bay strips a part lying on the floor for scrap, and spends 10 on one upgrade of a part.
- **Scrap.** From stripping, from a door's prize (10, 11 or 12 by sector), and from the Prospector's two upgrades. The HUD shows it for a few seconds after it changes.
- **Blades and guard.** Six melee arms (Arc blade, Wrecking ball, Rip saw, Pile driver, Grapple, Shock maul) and the Rush pack. Each melee hit gives guard, which takes one hit whole, and stops a small enemy for a moment. Guard has a row of its own over ARMOUR in the HUD.
- **Parts that go together.** Eight heads and backs that work with a kind of arm (every arm has a `family`), and 14 couplings, found by trying and kept in the codex.
- **Fourteen rarer Veil-touched parts.** Four are cores, two legs, four arms, two heads and two backs. Two of the cores say what each slot takes: the bay, the builds, the loot and the mech's body ask the core.
- **How they look.** A mark in your bullet colour for every upgrade and coupling, a second mech, a loose hand, burning enemies, plates of guard. Parts a mech carries on its neck or rack are drawn and posed.
- **Joined with Phase 11:** the body's motion, landings, scenes and the launch pose and move every new part, and the launch no longer flashes with an odd build.

Checks, as the builders and the last mend report them:

- `tsc` is clean, and `npm run lint` and `npm run build` passed on the last mend. The whole unit suite passed: 8,063 tests. After the last tuning number changed, the launch, bay, tuning, panel and landing tests were run again on the final code (3,807 passed).
- Browser specs, run on a build of the final source: all passed but two. `frame-rate.spec` needs a graphics card, and skips itself on GitHub's settings. `stress.spec` (the game's own work under 8 ms a frame with 2,000 bullets) fails and passes by turns here, as other builders share the machine: this branch 10.0, 9.2 and 7.65 ms; the commit before, 7.96, 11.0 and 10.3 ms; under heavier load this branch 13.8, 14.7, 16.3 and 8.7 ms, and the Phase 11 branch 13.3, 12.8, 7.9 and 11.9 ms. The best runs are level. The branch's average was higher than the other's in the second round, so check it in GitHub's own run. At the first join a step cost about 0.1 ms more with 2,000 bullets than on the base (0.70 to 0.72 ms against 0.57 to 0.64), perhaps from the wider row of numbers for each bullet. It was not profiled.
- `scars.spec`, "the marks on the floor of halls", changed 109 pixels against a limit of 100 on the commit the join began from as well. It was not changed.
- Plain play is the same step for step as before the phase, in 32 recorded runs, with the new parts, couplings, guard, stagger and the bay's lean left out. With all of them in, the runs differ, as the plan asks.
- The pairs test: 1,525 pairs of parts and 400 whole machines, about a minute of play each. No number that was not a number, and none that could not be hurt or could not hurt. A sample of it (36 pairs and 8 machines, `pairs-sample.test.ts`) stays in the unit suite.
- Flashes in the launch, by the script that follows WCAG 2.3.1 (it needs Python, which the project does not have): 14 odd builds and the start, light, heavy and Paragon builds are all at most 0.155 of the field, from 11.4 s to the end at 480 by 270. Before, 10 of the 14 were over 0.25.
- The balance pilot (start build, level 0): practised won 48 of 48, newcomer 30 of 48. A melee build lived as long as a gun build or somewhat longer.
- Most mends have a test that was seen to fail on the old code, and the last mend measured before and after where a picture was the point. No test was skipped, and the ones whose expectation was changed are listed under decisions.

How to run it:

- `npm run dev`, then `?debug=1`. The panel's Build lists take an upgraded part as `part^upgrade` (`missile-rack^ripple`), and its Give scrap button gives enough for one upgrade. In a run, E opens the bay, and in it Z strips, R and T make an upgrade.
- `/dev/arms.html?arm=missile-pod^painted&scene=paint` shows an arm's upgrade at work, `/dev/gear.html` any part (`?core=fission-core^flashpoint`, `?foes=3`, `?dash=1`) and `/dev/bay.html?scrap=14&fit.leftArm=rip-saw^feeder&ask=0` the bay. [dev-handover.md](dev-handover.md) has the options.

What to playtest is in [playtest.md](playtest.md), under Parts. The values that matter most:

- `scrap.upgradeCost` (10), `scrap.civil`, `military`, `prototype`, `veil` and `backShare`, and the three door prizes in `src/data/sectors.json`.
- `guard.idleMs` (3000) and `guard.drainMs` (1000), then `guard.hits`, `perArm`, `most` and `stagger.ms`.
- `loot.strangeShare` and the Veil columns of `src/data/loot.json`; `together.lean`.
- `src/data/upgrades/*.json` and `src/data/couplings.json`: every number of every upgrade and coupling, all in the debug panel.
- `launchLight.shine`, `launchLower.shine` and `launchPose.shine`: how much polish the armour keeps in the launch.

Not done:

- Feel, sound and frame rate were not judged. No sound of the phase was heard.
- The stress spec has not passed on a quiet machine, and `frame-rate.spec` has not run.
- Hunter, Skate and the pair's second drone were first seen in a fight only at the join with Phase 11. The Leap upgrade was not seen at its moment: the bot cleared the room first.
- Odd builds were pictured in one landing only, the hard drop. Unit tests put five odd builds through every landing that suits their legs. The launch and the bosses' scenes were not pictured with odd builds.
- In a rolling landing some weapons still turn sharply in the one frame of the impact, as they did before.
- Hunter's ring and line were seen, but at the bottom left under the HUD.
- A second mech's Shock maul shows only its landing ring, with no warning before.
- Of the launch's flashing, only the slip build was measured at 960 by 540.
- Left-over scrap has nothing to buy late in a run. What it is for is the owner's to say.
- A mech carried by its own speed can drift back through a door it has just used (seed 6 of the door script). It did so before the mends.
- Files a little over 300 lines: `src/stage/bodywork.ts`, `src/stage/fightStage.ts`, `src/sim/run.ts`, `src/sim/player.ts`, `src/sim/world.ts`, `src/models/forms/torso.ts` and `src/models/forms/weaponRight.ts`, as well as those that were over before.

## Phase 11: arrivals

Built by several helpers side by side on their own branches, then joined
one after another and gone over by two reviewers. Phase 12's work was on its
own branch, and was joined to it later: see Phase 12 above. Nothing here has been played or heard by a person, and the frame rate was never judged: this
machine draws WebGL in software.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 31 Dec 2026 | `24e5ca0` | The write-up of the three below.                                                                                                                                                                                                                                                                                                                                                             |
| 31 Dec 2026 | `c1d845c` | **A room with a fight locks as you enter** (`319250a`), asked for by the human. It used to lock 0.7 s later, 36 px from the door you came by. The doors slam, knock if pushed, and say why once. Then gone over by a second pair of eyes: no way out early and none to be shut in for good was found, and the look was made again, as it did not say "shut".                                 |
| 31 Dec 2026 | `2aef34e` | **Dark synth music for the launch,** asked for by the human in place of a piece that was "too mario-ey and upbeat". New voices, a desk they play into, and three takes: `cold`, `drive` (in use) and `machine`. The launch's own sounds are lower and rougher too.                                                                                                                           |
| 31 Dec 2026 | `85023c4` | **The launch lit shot by shot.** The pose has its wings and the dive its trail back. The breech, which the first mend had not been measured on at 60 frames a second, stood at 0.40 to 0.43 against a limit of 0.25, and is mended. All of it is now at 0.19 or under.                                                                                                                       |
| 31 Dec 2026 | `3422cf7` | A browser test waits for a boss's scene to take a press, not for a time: it failed on GitHub's slower machine.                                                                                                                                                                                                                                                                               |
| 31 Dec 2026 | `b60d2b3` | The write-up: decisions, this entry, the developer handover, the playtest list and the plan.                                                                                                                                                                                                                                                                                                 |
| 31 Dec 2026 | `b84f155` | **The reviews' mends.** A landing plays only in a sector new to the run. A boss's end keeps its blade, shield and shot light out until the camera is nearly home. A press that ends a scene is spent, and what you held as a boss came goes on. Feet and heads stay between the bars on every kind of legs. The window's focus listeners no longer hear the buttons that take or lose focus. |
| 31 Dec 2026 | `1b57f2d` | The launch, mended for the published rule on flashing pictures (`3fcee52`). Measured at 0.16 of the field against a limit of 0.25, but only from the rings on: see `85023c4`.                                                                                                                                                                                                                |
| 31 Dec 2026 | `d04530c` | The whole body's motion, joined with the scenes. No pose of a scene, the launch, the bay or the title moved by more than 0.001, over 1,956 and 417 poses.                                                                                                                                                                                                                                    |
| 31 Dec 2026 | `32fa953` | The landings and the bosses' scenes, joined with flying, six legs, tracks and the launch. Cover in the way of a scene is left out.                                                                                                                                                                                                                                                           |
| 31 Dec 2026 | `e3eb68b` | An entrance and an end for each of the six bosses.                                                                                                                                                                                                                                                                                                                                           |
| 31 Dec 2026 | `184c34a` | Eight landings, and the player they run on.                                                                                                                                                                                                                                                                                                                                                  |
| 31 Dec 2026 | `10a4c3c` | The whole body of a mech thrown about as it moves, turns, fires and dashes. Barrels stay on the line of the shot.                                                                                                                                                                                                                                                                            |
| 30 Dec 2026 | `890a56a` | The launch, rebuilt as a shot from a rail cannon. `5a09b94` held its bright moments to three in a second.                                                                                                                                                                                                                                                                                    |
| 30 Dec 2026 | `0afed90` | Mechs on thrusters, six legs and tracks (crawler legs).                                                                                                                                                                                                                                                                                                                                      |
| 30 Dec 2026 | `93e2e5d` | The first launch, a drop through a hatch. Replaced by the rail cannon the same day, but its words, draw and records stayed.                                                                                                                                                                                                                                                                  |

What was built:

- **Legs.** Two-legged mechs fly just off the floor on thrusters: biped legs
  burn at the calf and heel, sprint legs in thin needles, hover legs in soft
  skirts, and slip legs with no flame. Siege legs are now six legs. Crawler
  legs are new: tracks, carry 28, 170 px/s, with a dash of 110 px. The Breaker
  starts on six legs and runs at 195 px/s, up from 167. A part that is
  offline sputters and hangs low.
- **The body.** It leans into a move, throws itself into a start, lies back
  to brake, turns head first, and answers each shot and hit. Every kind of
  legs has a dash pose of its own. Guns measured over hard turning and firing:
  0.00 degrees off the shot for all nine, on two legs.
- **Landings.** Eight, in `scenes.json`: hard drop, burn, skid, pod,
  break-in, kick-off, anchor and roll. One plays on coming to a sector that is
  new to the run, and the last few are kept out of the draw. Your mech's own
  parts are in them.
- **Boss scenes.** An entrance and an end for each of the six, about 4.5 s
  the first time and 2 s after, and about 3 s for an end. The end plays over
  the fall that was there.
- **Cover in the way.** A block nearer the camera than what is shown, taking
  over 4% of the picture, is left out of a scene from its first frame and
  comes back on the way home.
- **The launch.** A run begins in the breech of a rail cannon. Four close
  shots, the doors, the rings lighting, the shot, the ride, the pose over
  the planet and the dive. The part after the words takes about 9.8 s, and the
  film with its opening runs 16.6 s. Four odd launches, and five still
  pictures with reduced motion. The words are in `launches.json`.
- **Presses.** The launch, the landing and play each take a press of their
  own. A press that ends a scene does nothing else, and a key held through one
  does not end the next.
- **Sound.** New, with no one having listened: thruster rush, dash, heavier
  steps, track clatter, the launch's effects and its music, the scenes'
  fall, jets, thud, crunch, scrape, clang, grind, bolts, rubble and servo,
  and one for each boss.

Checks, on the code as it stands:

- `tsc`, lint and `npm run build` are clean. Unit tests: 180 files, 5,250
  tests, all passed, none skipped. Browser specs: scenes, launch, smoke,
  controller, weapon, arsenal, movement and menus (56 tests), and then
  boss-scenes, run, bosses, light and visits (25 tests). Not run on the final
  code: dash, backs, legs, picture, stress and the rest.
- `src/sim` is not changed by the scenes or the body. Three recorded runs
  (seeds 11, 2027 and 90210) give the same hashes before and after.
- Flashes, by a script that follows WCAG 2.3.1, on films of the whole launch at
  60 frames a second: worst 0.170 (start build), 0.163 (light), 0.192 (heavy),
  0.173 (the Paragon's), against 0.25. Red is 0.011 or less. The measure needs
  Python, which the project does not have. Two seeds were filmed, and four odd
  launches but for the one without a hiss.
- After the last three were joined: the unit tests of the launch, and the
  launch, boss-scenes, music, sound, doors, run and saves browser specs. The
  counts above are from before them.
- Several of the mends were taken back out one at a time, and a test failed
  each time.
- Cost: the body adds about 0.01 ms of script a frame. Six legs draw about
  175 calls where they drew 151.

How to run it:

- `npm run dev`, then New run from the title for the launch, a landing and
  play. `?landing=<id>` plays one landing at each arrival. `?scenes=0` turns
  all scenes off. For a launch, `?launch=N` fixes its draw, and
  `?launchstep=N` makes each frame count for N ms.
- `/dev/scenes.html?scene=burn&legs=slip-legs&strip=12&to=1.12` shows any
  scene in strips. `/dev/launch.html?launch=5&shot=pose&share=0.5` shows a
  moment of the launch. [dev-handover.md](dev-handover.md) has the rest.

What to playtest is in [playtest.md](playtest.md), under Arrivals. The values
that matter most:

- `scenes.landingMs`, `entranceMs`, `endMs`, `briefMs`, `keptOut`, `bar`,
  `coverShare`, `coverNear`, `homeCut`, `hudBack` and `deafMs`.
- `flight.risePx`, `leanDeg`, `trailDeg`, `bobPx` and `liftMs`; `jets.*`;
  `tread.*`; `rushSound.volume` and `trackSound.volume`.
- `body.amount`, `body.calmShare`, `body.backShare` and `body.wakeMs`, and
  the `turning`, `recoil`, `loose`, `idle`, `heavy` and `dashPose` groups.
- `launch.beatMs` (the speed of the whole launch), `poseBeats`, `oddChance`,
  `armMs`; `launchCamera`, `launchLight`, `launchFlame`, `launchWorld`,
  `launchSound` and `launchMusic`. Raising the launch's lights brings the
  flicker back: film and measure it again.

Not done:

- Feel, sound and frame rate were not judged. The sounds and the launch's music
  were checked by their levels, pitches and pictures, and not by ear.
- Which of the launch's three takes stays is for the human to say. The other
  two go then.
- A faint shade stays on the floor where a block of cover was left out. In
  one Loom room a machine frame stands at the picture's edge, as it is no
  nearer than the Loom.
- The backs of the set and the black above the walls in low shots; the
  Paragon's shot with both of you in it is small; the Drover's orange light
  falls on your mech before you see its source.
- A blade's sweep shows again for the moment it has left to run, after a
  boss's end. A mech right against a boss can overlap it at the side in the
  later break-up shot.
- The shoulders of a six-legged mech are wider than the pod's posts.
- The setting is still named "Screen shake", but it also calms the sway and
  removes dash spins. The hint still says "WASD to walk".
- The words in `launches.json` (lines like "Hatch in five..." and "Releasing."
  and the four odd launches) are for the owner to judge.
- Files over about 300 lines: `skeleton.ts`, `machine.ts`, `pictures.ts`,
  `enemyActor.ts`, `fightStage.ts`, `mechActor.ts` and `bodywork.ts`.

## Phase 10: reasons to return

Four helpers built it, and three reviewers went over the joined result. The
Pilot, a test player that plays as a person does, was made beside it.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                                                               |
| ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 30 Dec 2026 | `fddb89b` | **The review's mends.** The Turnstile is drawn where its shots leave and where they are stopped, and the view turns to a boss that wakes out of sight. The Twain can be seen in the dark. A prize no longer repeats the modified part you wear. No fault was found in how the second bosses fight, over 150 fights with each rule of theirs checked at every step. |
| 30 Dec 2026 | `0b7a627` | The Pilot: a measure of danger that sees, waits and dodges like a player.                                                                                                                                                                                                                                                                                          |
| 30 Dec 2026 | `445e237` | Seven modifiers, and the parts made with them.                                                                                                                                                                                                                                                                                                                     |
| 30 Dec 2026 | `626840f` | A second boss for each sector: the Drover, the Turnstile and the Twain.                                                                                                                                                                                                                                                                                            |
| 30 Dec 2026 | `a1cb132` | Eight threat levels, elites with two traits, and the row on the New run screen.                                                                                                                                                                                                                                                                                    |

The Pilot against all six bosses, 20 fights each, at level 0. Each cell is fights
won, seconds, and hits taken.

| Boss       | Build | Newcomer       | Practised      | Good          |
| ---------- | ----- | -------------- | -------------- | ------------- |
| Gatekeeper | Heavy | 20, 31 s, 1.1  | 20, 30 s, 0.1  | 20, 30 s, 0   |
| Drover     | Heavy | 19, 35 s, 2.4  | 20, 31 s, 0.7  | 20, 33 s, 0   |
| Loom       | Heavy | 20, 43 s, 0.9  | 20, 43 s, 0    | 20, 42 s, 0   |
| Turnstile  | Heavy | 19, 47 s, 2.1  | 20, 42 s, 0.1  | 20, 41 s, 0   |
| Paragon    | Heavy | 19, 54 s, 2.8  | 20, 47 s, 0.3  | 20, 47 s, 0   |
| Twain      | Heavy | 15, 62 s, 4.3  | 20, 55 s, 0.6  | 20, 55 s, 0   |
| Gatekeeper | First | 16, 74 s, 3.7  | 20, 76 s, 0.8  | 20, 69 s, 0   |
| Drover     | First | 8, 64 s, 5.8   | 20, 66 s, 1.0  | 20, 64 s, 0   |
| Loom       | First | 11, 120 s, 5.3 | 20, 104 s, 0.3 | 20, 98 s, 0.1 |
| Turnstile  | First | 5, 89 s, 6.0   | 20, 111 s, 1.1 | 20, 104 s, 0  |
| Paragon    | First | 11, 120 s, 5.2 | 20, 108 s, 1.3 | 20, 103 s, 0  |
| Twain      | First | 1, 95 s, 6.8   | 19, 121 s, 1.3 | 20, 118 s, 0  |

## Phase 9: places

Five helpers built it side by side. Two reviewers went over the joined result
and mended seven faults. A test player built for later phases found one of them
as well: a fight that could not end.

| Date        | Commit    | Task                                                                                                                                                                                                                              |
| ----------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 Dec 2026 | `0f2aa20` | **The review's mends.** No enemy stands blind behind cover or hangs over it for good. The Deep Floor's marks can be seen, and heaped scorches no longer make a hole. The arrow to an enemy out of view keeps clear of the panels. |
| 30 Dec 2026 | `0ef185f` | The marks a fight leaves on the floor, and an edge light for Veil-touched parts.                                                                                                                                                  |
| 30 Dec 2026 | `6f332cc` | Crates break under fire, shells and charges, and a run remembers which.                                                                                                                                                           |
| 30 Dec 2026 | `4e883ca` | Ten more layouts, crates in half of the fights' rooms, and rooms turned by the seed.                                                                                                                                              |
| 30 Dec 2026 | `512cf05` | A floor and walls of its own for each sector.                                                                                                                                                                                     |
| 30 Dec 2026 | `2e9c43d` | Cover made for each sector.                                                                                                                                                                                                       |
| 30 Dec 2026 | `a1dd9d5` | The plan, and the pieces its tasks share.                                                                                                                                                                                         |

## Phase 8: choices

Four helpers built it side by side. Two reviewers went over the joined result,
proved four faults and mended them.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                    | Checks                                                             |
| ----------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 30 Dec 2026 | latest    | **The review's mends.** Parts paid that could lie on a door, in cover or on their twin; three sentences that were not quite true. The debug panel goes to any fight of a sector.                                                                                                        | 2,674 unit tests, lint and build. The browser tests run on GitHub. |
| 30 Dec 2026 | `790476d` | **Choices.** A prize behind every door, shown by a sign; an elite room in every sector that pays a choice of two; maps that branch; 12 new fights, all graded by measuring them, most of them drawn afresh each run; near misses that shed heat; a gun that cools fast once you let go. | 2,664 unit tests, lint and build. The browser tests run on GitHub. |

## Phase 7: fights you can read

The first phase of [roadmap 2](plans/roadmap-2.md), which came out of five
reviews of the game as it stood after Phase 6. Five helpers built it side by
side, four more reviewed the joined result, and what they proved is mended.

| Date        | Commit    | Task                                                                                                                                                                                                     | Checks                                                                                                                                        |
| ----------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 Dec 2026 | `4d97663` | **The review's mends.** 20 faults proved and 18 mended: parts thrown out of a wreck and not into it, wrecks and thrown arms that vanished or hung when a setting changed, a slow leak, false sentences.  | 2,483 unit tests, lint and build. The browser tests run on GitHub.                                                                            |
| 30 Dec 2026 | `05b9636` | **Fights you can read.** Hits that light plates, bosses that enter in view and come apart, a sign on the floor for each kind of elite, lights on your own mech, larger parts and doors that show a lock. | Nine boss falls in a row held at 157 to 159 geometries: no leak. A fall draws about 107 calls against 70 before, not measured on a real card. |
| 30 Dec 2026 | `05b9636` | **Words.** A HUD half as large again, notes when a part goes offline, How to play, and a summary that names what ended the run.                                                                          | Text of at least 12 px everywhere, checked at 1024x768 to 2560x1440.                                                                          |
| 30 Dec 2026 | `fee88aa` | The simulation's side of the bosses' entrance and fall, and roadmap 2. GitHub's browser tests split over eight machines.                                                                                 | CI passed.                                                                                                                                    |

## Phase 6: menus, settings, a controller and music

The last phase of the roadmap, in one commit. It was reviewed five
times, and what those found is fixed in it. The bot plays 100 seeds with each build, once
unhurt and once not (`RUNS=100 npm run balance`). The plan aimed for runs of
15 minutes or more and bosses of 40 seconds or more, which these miss: see
decisions.md for why the numbers stay until a person has played.

| Build    | Minutes a run (median, 95%) | Its bosses, seconds (medians) | Fights over 90 s | Won when it can be hurt |
| -------- | --------------------------- | ----------------------------- | ---------------- | ----------------------- |
| Standard | 12.6, 14.2                  | 43, 45, 53                    | 15 of 2183       | 0                       |
| Skimmer  | 10.5, 13.6                  | 31, 37, 41                    | 2 of 2183        | 8                       |
| Breaker  | 10.6, 13.4                  | 29, 29, 37                    | 2 of 2183        | 5                       |

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Checks                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 Dec 2026 | `eecee68` | **Menus, settings, a controller and music.** The title, pause, settings, new-run and summary screens, all HTML, by mouse, keys or controller. Settings for sound, picture, three pairs of bullet colours, an assist that slows enemy bullets, and every key. Three starting builds, two of them to open. Hints that go once you have done the thing. Music for each sector, made in the browser from data, which builds with the fight. A held door that gives way when pushed. | 2,142 unit and 120 browser tests pass, and lint. The browser tests also pass at about 4 frames a second, a quarter of the game's full speed, as GitHub's machine may give. CI check here: 4.2 to 4.7 ms of work a frame, 5.5 to 7.1 at the 95th percentile, now without the models being built. No frame rate: it needs a graphics card. GitHub passed all of it, in 36 minutes at 3 frames a second: 5.28 ms of work, 6.7 at the 95th percentile. |

## Phase 5: the veil, the codex and saves

In one commit too. A run in progress and the counts of what you have met
are kept by the browser from here on.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                                                                                                       | Checks                                                                                                                                                                                                                                               |
| ----------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 Dec 2026 | `193f33d` | **The veil, the codex and saves.** Six Veil-touched parts, each breaking a rule of its slot, and the exposure they bring: phantom bullets, drawn as rings, that do nothing. A light for each sector, a lamp on the mech, and light on the floor from the bullets. The codex, with a page and a turning model for all 34 parts and 12 enemies. A run saved at every calm moment, and a record of past runs. | 1967 unit tests and 97 browser tests, lint and build, all on the build machine. 2,000 bullets there: 7.3 ms work a frame, 10.2 ms at the 95th percentile, drawing in software. Not checked: the frame rate, the difficulty, and how any of it feels. |

## Phase 4: loot and enemies

In one commit, like the two phases before it. The bot of Phase 3 plays the
whole game with it: 100 seeds with each preset, invulnerable.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                                                                                                    | Checks                                                                                                                                                                                                                                               |
| ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 Dec 2026 | `5cc5bd2` | **Loot and enemies.** 28 parts, up from ten: arms that sweep, block, spin up, seek and lob, a drone, two more backs with abilities of their own, four legs, and heads and cores that change a rule. Loot by sector and tier. Nine kinds of enemy, elites with four traits, and three bosses in three phases each, in 34 fights. Warnings, shells and arrows at the edge of the view. All of it in data. | 1765 unit tests and 76 browser tests, lint and build, all on the build machine. 2,000 bullets there: 7.1 ms work a frame, 11.0 ms at the 95th percentile, drawing in software. Not checked: the frame rate, the difficulty, and how any of it feels. |

## Phase 3: a run

Built like Phase 2b, in one commit. A test bot plays whole runs in the unit
tests. Over 85 seeds, invulnerable, it always reached the end: about 11.5
minutes a run, fights of 8 to 41 seconds and bosses of 43 to 88.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                                                          | Checks                                                                                                                                      |
| ----------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 29 Dec 2026 | `c24790e` | **A run.** Three sectors of rooms grown from the seed, from 17 room templates and 20 encounters. Doors that lock for a fight, waves, the salvage bay with its bench and three offers, a stand-in boss, the lift, the end. Doors, bench, stands and lift on the stage. The map, wave and boss bar in the HUD, and the summary. | 1241 unit tests and 56 browser tests, lint and build, all on the build machine. Not checked there: the frame rate, and how any of it feels. |

## Phase 2b: the 3D look

Built in one go by an orchestrating session and its helpers, so it has one
row per part of the plan and lands in one commit. The machine it was built on
has no graphics card: there are no RTX 3060 numbers for it yet.

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                          | Checks                                                                                                                                                                  |
| ----------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29 Dec 2026 | `d73980b` | **The 3D look.** Two canvases, three.js below and Phaser above. The reference page's model kit, bodies and fifteen part shapes ported to TypeScript. The room, mechs, Husks, salvage and effects on the stage. The refit bay, browsed from inside. The HUD in the bay's type. Quality levels. | 995 unit tests and 52 browser tests, lint and build, all on the build machine. Not checked there: the frame rate, which needs a graphics card, and how any of it feels. |
| 29 Dec 2026 | `4ae2221` | The roadmap to Phase 6, this phase's plan, three.js and the two fonts.                                                                                                                                                                                                                        |                                                                                                                                                                         |

## Phase 2: parts

| Date        | Commit    | Task                                                                                                                                                                                                                                                                                              | Checks                                                                                |
| ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 13 Dec 2026 | `a69a908` | **11, browser tests and the presets.** `?build=light` and `?build=heavy`. Browser tests for both presets and the HUD's slot marks, each weapon firing, and a refit from a Husk's drop to a fitted part. The smoke test plays the light build. A public developer handover, this log and a README. | 825 unit, 41 browser; 60 fps, 0 late, work 0.71 ms. Software: 26 fps, work 1.18 ms    |
| 13 Dec 2026 | `ca4ac26` | **10, readability and sound.** Each weapon's shot sound lives in its part in `parts.json`. New sounds for the pulse, a lost part and a fitted part. Room colours checked, none changed.                                                                                                           | 821 unit, 37 browser; 60 fps, 0 late, work 0.7 ms                                     |
| 13 Dec 2026 | `1a9876c` | **9, the refit screen.** Camera zoom, the schematic with slot boxes and lines, the budget bars with their preview, pick then confirm, the fitted part sliding on.                                                                                                                                 | 793 unit, 35 browser; 60 fps, 0 late, work 0.83 ms                                    |
| 10 Dec 2026 | `2d27249` | Fix: the panel's browser test freezes the game before comparing screenshots. It had timed out on GitHub once the Husks arrived.                                                                                                                                                                   | CI passed                                                                             |
| 10 Dec 2026 | `4090821` | **8, salvage.** Husks drop parts, parts lie on the floor, E opens the refit, replaced parts drop.                                                                                                                                                                                                 | 734 unit, 35 browser; 60 fps, 0 late. CI failed on the panel test, fixed in `2d27249` |
| 9 Dec 2026  | `b3b4667` | **7, parts as health.** Pips first, then parts go offline with weak functions, the core last. The HUD's slot marks.                                                                                                                                                                               | 696 unit, 34 browser; 60 fps, 0 late                                                  |
| 9 Dec 2026  | `17a04fb` | **6, head and back.** The scanner's warnings and the pulse.                                                                                                                                                                                                                                       | CI passed                                                                             |
| 9 Dec 2026  | `49df9a7` | **5, cores and legs.** The overclocked core, and hover legs that glide.                                                                                                                                                                                                                           | CI passed                                                                             |
| 9 Dec 2026  | `e7a2d09` | **4, the weapons.** Scattergun, beam cutter and charge lance.                                                                                                                                                                                                                                     | CI passed                                                                             |
| 9 Dec 2026  | `b85bbbb` | **3, budgets.** Power, weight against carry, and heat loads.                                                                                                                                                                                                                                      | CI passed                                                                             |
| 8 Dec 2026  | `115be44` | **2, two arms.** Shared heat, each arm's gun.                                                                                                                                                                                                                                                     | CI passed                                                                             |
| 8 Dec 2026  | `b1dc854` | **1, parts data and the build.** The parts schema and the starting build.                                                                                                                                                                                                                         | CI passed                                                                             |
| 8 Dec 2026  | `9ac02c3` | Phase 2 plan approved (`docs/plans/phase-2.md`).                                                                                                                                                                                                                                                  |                                                                                       |

## Phase 1: one room, one enemy

| Date       | Commit    | Task                                                                          |
| ---------- | --------- | ----------------------------------------------------------------------------- |
| 8 Dec 2026 | `4ad86b9` | Phase 1 done: the current phase is now Phase 2.                               |
| 8 Dec 2026 | `a58c1a5` | Browser tests run one at a time.                                              |
| 8 Dec 2026 | `80349e2` | The CI timing check runs on until 60 frames, and shows its numbers on GitHub. |
| 8 Dec 2026 | `2cb07bd` | **11, browser tests.**                                                        |
| 8 Dec 2026 | `20ac2e9` | **10, placeholder sound.**                                                    |
| 8 Dec 2026 | `fae521e` | **9, readability pass.**                                                      |
| 7 Dec 2026 | `9056138` | **8, the Husk.**                                                              |
| 7 Dec 2026 | `e81ae20` | Browser-test failures show as annotations on GitHub.                          |
| 7 Dec 2026 | `64fba4d` | **7, armour.**                                                                |
| 7 Dec 2026 | `31a3862` | **6, patterns, autocannon and heat.**                                         |
| 7 Dec 2026 | `e330e51` | **5, bullets.**                                                               |
| 7 Dec 2026 | `b4a0db5` | **4, dash and hitbox.**                                                       |
| 6 Dec 2026 | `0748e13` | **3, movement and camera.**                                                   |
| 6 Dec 2026 | `05b88f7` | **2, debug panel.**                                                           |
| 6 Dec 2026 | `6156a59` | **1, content data, fixed-step world and the room.**                           |
| 6 Dec 2026 | `91d9975` | Phase 1 plan approved.                                                        |

## Phase 0: setup

| Date       | Commit    | Task                                           |
| ---------- | --------- | ---------------------------------------------- |
| 6 Dec 2026 | `3a3005c` | Phase 0 done.                                  |
| 6 Dec 2026 | `b028bde` | Deploy the tested build to GitHub Pages.       |
| 6 Dec 2026 | `cf73bbe` | CI on every push.                              |
| 6 Dec 2026 | `90e46df` | Playwright smoke test.                         |
| 6 Dec 2026 | `ef8117b` | Boot scene with seed, frame rate and renderer. |
| 6 Dec 2026 | `f790f52` | Seeded generator for the simulation.           |
| 6 Dec 2026 | `3d8ff05` | Vite, TypeScript, tests and lint.              |
| 6 Dec 2026 | `7b92515` | Housekeeping and the approved plan.            |
