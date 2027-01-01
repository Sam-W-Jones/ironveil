# Phase 11 plan: arrivals

Asked for by the human on 30 Dec 2026, and approved under the standing approval in [roadmap-2.md](roadmap-2.md). It takes the place of the finishing phase, which is now Phase 16.

**Done when** your mech flies on its thrusters, or stands on four legs, six or tracks; when you see it land in each new sector, never the same way twice running; when a run begins aboard the ship, with a few words that depend on how the last one went; and when all six bosses have an entrance and an end of their own. All of it can be skipped with one press, and turned off.

## 1. What a cutscene is

- **The simulation waits.** A scene is only a picture: no step runs while it plays, so a seed and its inputs still replay the same run, and no save changes shape. What it shows is where the simulation already is when it ends.
- **A scene is data** in `src/data/scenes.json`, checked with Zod: how long it is, its shots, and its cues. A shot is where the camera is, what it looks at, and how it moves from one to the other. A cue is a time and a thing to happen: a pose, dust, sparks, a light, a shake, a sound, a caption. A new scene made of the same things needs no code.
- **It has a camera of its own,** with perspective, near the floor. The last shot ends on the view the fight is played from, by a cut or a move, so you never lose where you are.
- **Any key, button or click skips it.** A press that skips does nothing else: it does not fire or dash.
- **Settings:** `Cutscenes`, on or off. With reduced motion asked for, the camera stands still and nothing shakes.
- Lengths live in tuning, and every one is short: a landing about 2.5 s, a boss's entrance about 4.5 s the first time you meet it and about 2 s after that, an end about 3 s, a launch about 6 s.

## 2. Landings

On entering each sector, the first one included. Each is a different way for a heavy machine to stop falling:

| Landing   | What happens                                                                     |
| --------- | -------------------------------------------------------------------------------- |
| Hard drop | Straight down, one knee and one fist on the floor. A ring of dust, then it rises |
| Burn      | Down on its jets, slower and slower, which cut out a metre up                    |
| Skid      | In low from one side, sliding across the floor in sparks, to a stop at the mark  |
| Pod       | A drop pod strikes first. Its sides blow off, and the mech steps out             |
| Break-in  | Pieces of roof fall first, then the mech among them                              |
| Kick-off  | It strikes a wall with both feet and springs off it to land facing the room      |
| Anchor    | It drives an arm into the floor to stop itself, and pulls it out                 |
| Roll      | Down on one shoulder, over once, and up with its guns raised                     |

- **They suit the mech.** Hover legs never touch the floor, four legs land flat on all of them, and each arm is the one you have fitted.
- **They vary.** One that has just been seen is not drawn again until most of the others have been. Which way it faces, its side and its speed differ too.
- What is on the floor when it ends, cracks and scorch, goes through the marks of Phase 9.

## 3. The launch

Built first as a slow drop through a hatch. Changed by the human the same day: it should have a lot of motion, as if the mech is fired out of the ship by a rail cannon, and feel heroic, as in mecha anime.

- **A run begins aboard the ship, in the breech of a rail cannon.** Your mech is locked onto a sled, feet clamped, and lowered into place. The outer doors open far down the barrel, on the dark and the planet. The rails light in turn, away from you, faster and faster. It braces. It is fired.
- **It is fast, and always moving:** seven or eight short shots, no still camera, cuts on the beat, and each shot carries the last one's motion on. Close on the eyes as they light, a hand closing, the clamps slamming home; down the barrel as the rings light; low and wide as it goes past; with it, inside the barrel; and outside, as it bursts from the ship's side.
- **It ends on a fall:** clear of the ship it tips over the edge, falls through burning air and cloud, and comes out under it over a lit town, braking on one long burn, with a cut just before it touches. The landing takes that up. (The plan had a held pose with thrusters like wings, and a dive; see "As built".)
- **Drawn the way such things are drawn:** a wide lens close by, speed lines, held frames before a blow, the picture smeared along the way it is going. Your own mech, with the parts you have fitted.
- **It has music of its own,** a rising phrase that lands on the shot.
- **Control speaks,** in two to four short lines, set as words on the screen, over the locking in. Their dryness stays: the picture is the hero, and the voice is at work. They differ after a first launch, a lost run, one you ended yourself, and a won one. After a lost run they can name where it ended, or what ended it. The rails wait for the last of them.
- **The words never say who is flying.**
- **Now and then a launch is a little wrong.** It is rare, small, and passes without comment. The chance is in tuning.
- The lines are data, in `src/data/launches.json`. None is repeated until the others that fit have been heard.
- About ten seconds at the time of the plan (see "As built" for what it is now), and any key skips it. With reduced motion it is a few still pictures, with no streaks and no flashes.

## 4. Bosses

Each of the six gets an entrance and an end that only it could have.

| Boss       | Entrance                                                                                 | End                                                         |
| ---------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Gatekeeper | Folded shut across the far door like part of the gate. Lamps light in turn, and it rises | Its legs go one at a time, and it settles as a gate again   |
| Drover     | Heard before it is seen. It comes out of its own dust and scrapes one foot               | It makes one more charge, and does not reach you            |
| Loom       | Lines of light are strung across the dark. Then you see what holds them                  | The lines go slack, one after another                       |
| Turnstile  | A round plate in the floor. It turns, and goes on rising                                 | It winds down, turning slower and slower, until it stops    |
| Paragon    | It kneels with its back to you. It stands, turns, and takes the stance you are in        | It kneels again, and its lamps go out from the feet upwards |
| Twain      | One of it walks out. Then the other steps out from behind it                             | One falls. The other stops, turns to it, and falls as well  |

- The name card of Phase 7 becomes part of the entrance. With cutscenes off, a boss arrives as it does now.
- The end is played over the fall that is already there, `src/stage/bossFall.ts`, from a camera close to it.

## 5. Sound

New sounds, made with the synth as all of them are: the locks, the rails charging, the shot, the fall, five kinds of impact, a pod's bolts, and one sound for each boss. The music ducks under a launch, and stops before a boss's entrance.

## 6. How your mech moves

Added by the human on 30 Dec 2026: your mech should look as if it floats on thrusters, not as if it walks, and heavy legs should be something other than two legs.

- **On two legs it flies, just off the floor.** Its feet never step. Thrusters in its feet, calves and back hold it up and push it: they burn harder on the side away from where it is going, flare for a dash, and settle to a low flame at rest. It leans into a move, its legs trail behind and swing through as it turns back, and it dips and rises a little when still. Its shadow lies apart from it, dust runs out beneath it, and its lamps and flames light the floor.
- **How it plays does not change:** it still starts and stops at once. Only the picture has weight.
- **Heavy legs stay on the floor,** and there you see and hear every step:

| Legs         | What they are              | How they play                                                                                           |
| ------------ | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| Quad legs    | Four legs, as now          | As now: weight never slows them                                                                         |
| Siege legs   | **Six legs,** low and wide | As now: they carry a great deal                                                                         |
| Crawler legs | **Tracks.** New, military  | They carry the most of all and are never slowed by weight, but are the slowest, with a short, hard dash |

- **The other two-legged kinds are told apart by how they fly:** hover legs on a skirt of wide, soft jets, gliding as they do; sprint legs on narrow, bright ones; slip legs on something that gives no light on the floor.
- **A part that is offline shows it:** one side's jets cough and go out, and it hangs low on that side.
- The Breaker, the heavy starting build, begins on six legs. Its weight has slowed it by a quarter until now.
- **The whole body moves, and not the legs alone.** Added by the human the same day, as the mech looked static and rigid. What happens to one part of it runs on through the rest, a little late and a little too far, and then settles:
  - It throws itself into a start, banks through a curve, and swings its legs forward to brake. Turning back hard, it all but lies down.
  - The head turns to a new aim first, then the shoulders, then the hips. A sharp turn carries the arms past, and they come back.
  - Each shot runs from the gun through the shoulder into the body, as hard as the gun is heavy. A charging arm makes it brace, and letting go throws it back.
  - A dash is a pose, and each kind of legs has its own: a lunge, a spin, a carve, a leap.
  - A hit jolts it away from where it came from.
  - Loose things swing: aerials, cables, hanging plates, an arm with nothing in it.
  - Standing still, it breathes, looks about, and shifts its guns.
  - On six legs the body sways and sinks with each step; on tracks it rocks as it starts and stops.
- **None of that moves the hitbox, where shots start, or how soon it answers you.** The barrels point where you aim whenever they fire.
- The Paragon is a machine like yours, and moves as yours does. Every other enemy walks, rolls or flies as before.
- A landing ends with the feet on the floor. Then the thrusters light and lift it off.
- In the bay, and on the title, it stands.

## 7. How it is tested

- Unit tests: every scene's data, its times and what it names; which landing is drawn, and that it varies; which launch is drawn, for each way the last run went, and how often an odd one is.
- Browser tests: a scene plays and hands the game back where it was; a press skips it and does nothing else; off means off; no step runs meanwhile.
- `scenes=0` in the address turns them off, for every other browser test.
- Pictures of every scene at four moments, looked at by someone who did not make them.

## As built

Built on 30 and 31 Dec 2026. How it was made is in [log.md](../log.md), and the choices nobody had planned are in
[decisions.md](../decisions.md). Where it differs from the plan:

- **Sections 1, 2 and 4 are as planned:** scenes are data in `scenes.json`; the
  simulation waits; there are eight landings and six entrances and six ends; any
  press skips, and the setting is `Cutscenes`. `?scenes=0` turns them off. An
  entrance is about 4.5 s the first time and 2 s after, an end about 3 s, a
  landing about 2.6 s (`scenes.landingMs`).
- **A landing plays in each sector new to the run,** not at each arrival. Coming
  back to a sector's first room plays none. Which landing comes is drawn with the
  last five kept out (`scenes.keptOut`).
- **Which legs a landing suits.** Two-legged mechs all fly now, so they stand
  on their feet in a scene, with their thrusters out, and lift off when it ends.
  Hover legs come down on wide jets and break nothing. Slip legs come down on
  threads, with no flame. Four legs, six and tracks each have poses of their
  own. Six legs and tracks are left out of the kick-off and the roll.
- **The Gatekeeper is folded across the door you came in by,** not the far one:
  a boss room has one door. Where you are still in that doorway, it is folded
  against a wall without one.
- **Cover in the way is left out of a scene,** which the plan did not say. It
  comes back on the way home, and where a block could only come back in full
  view, the way home begins with a cut to half of it.
- **The launch is a shot from a rail cannon,** as section 3 was changed to say,
  with fourteen shots rather than seven or eight, all on one beat
  (`launch.beatMs`): lower, stand, clamps, eyes, doors, rails, brace, hold, pass,
  ride, out, and the fall's over, air and under (the first version had two
  clamps, four close looks, a pose and a dive; see "After the film"). It is much
  longer than the ten seconds planned. There are four odd launches (a ring that does not light, a second empty
  sled, the doors already open, no hiss), and six still pictures with reduced
  motion. The words are as planned, in `launches.json`.
- **The launch was brought under the rule on flashing pictures** (WCAG 2.3.1)
  after it was built, and is dimmer for it. The limit is 0.25 of the screen. The
  figures after the fall is in are in [dev-handover.md](../dev-handover.md).
- **Sound.** All the new sounds are made with the synth. The sector's music
  waits while the launch plays, where the plan had it duck. What it does before
  a boss's entrance was not looked at again.
- **Section 6.** Two-legged mechs fly, and six legs and tracks stand on the floor
  and are heard. The Breaker begins on six legs and is no longer slowed, so it
  runs at 195 px/s, up from 167. Crawler legs draw 1 power. The Paragon moves as
  yours does, except for dash poses. The whole body moves as the plan lists, and
  `body.amount` is how much. The setting against shaking leaves 0.3 of the sway
  (`body.calmShare`) and no dash spin.
- **How it was tested.** The unit tests and browser specs the plan names are
  there (`scene-*`, `launch-*`, `cutscenes`, `landings`; `scenes`, `boss-scenes`
  and `launch` specs). The pictures of every scene were looked at by the
  builders and two reviewers, and not yet by the owner.
- **Not done:** the frame rate and the feel of any of it, and how it sounds.
  What is left is in [log.md](../log.md) and in `docs/dev-handover.md`, under
  known issues.
- **Two things the human asked for on the way:** dark synth music for the launch, in
  three takes to choose from (the human chose `cold`, and the others are gone), and a
  room with a fight that locks as you enter it.

### After the film

The launch was changed once more, by the human's asks after the film of it was seen: a fall to the ground in place of the held pose, a superhero landing as the first room of every run, words that are larger and stay up longer, and scenes that go more slowly. Only those are listed here, with what changed. The choices nobody had planned are in [decisions.md](../decisions.md), under "The fall, the first landing and the words".

- **No held pose and no dive.** The pose (thrusters opening like wings, turning slowly for five beats) and the dive are gone, with their settings. From the shot `out` on there is one fall of 14.5 beats (6.9 s at the usual beat) with no held picture: `over` (the camera comes up behind and over the mech as it tips, and the planet goes from horizon to ground), `air` (the same move goes on, into burning air and cloud, with no cut), and `under` (out under the cloud at night over a town, a turn feet first, and one long burn, with a cut about 7 units above the ground; a mech stands about 11). The mech is never still from the muzzle on.
- **The launch's length.** The breech has two longer looks with a moving camera in place of four quick ones and two clamps, and the pass and the way out are longer. Counting the landing, about 37.5 s come before play (about 30.5 s and 7 s, start build), not the ten seconds planned. Any key skips, and a second one skips the landing. No shorter form for a launch already seen was made.
- **A superhero landing in the first room.** Each run's first room plays `first-landing` and no other: a drop on to one knee and the opposite fist, the other arm thrown back, the floor breaking from the fist, a ring of dust, and a struck camera, then a look up, a rise, and the camera going up to the view of play only when it stands. There are nine landings. Every kind of legs has its own pose in it, and the camera always shows knee, fist and face.
- **Cut on the beat.** The fall's last picture is cut, on the beat, to the landing, which begins one beat before the blow with the floor lit orange by the burn. One piece of music, `cold`, goes on through the fall and is struck off by the blow.
- **Larger words, up for longer.** One rule (`src/ui/wordsRule.ts`) gives every word that comes and goes its size and time, on a plate: 1200 ms and 80 ms a letter, at least 2400 ms, and never under 16 px (20 px for the launch's own lines). A Text setting, Normal or Large, makes them a third larger. HUD labels went from 10.5 to 13 px. The launch's lines are centred low.
- **Slower scenes.** No look in any scene is under 1.4 s, and the camera's way home takes at least 1.2 s. Landings are now 4.3 to 5.2 s, entrances 6.2 to 7.1 s and ends 5.3 to 5.8 s, each by `scenes.*Ms`. Boss scenes, which had never been measured for flashing, were, and several were over the rule until they were mended.
- **Not yet seen by the human:** how it feels, how it sounds and the frame rate. The questions for the human's playtest are in [playtest.md](../playtest.md).
