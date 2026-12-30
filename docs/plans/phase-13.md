# Phase 13 plan: the turn

Asked for by the human on 30 Dec 2026, and approved under the standing approval in [roadmap-2.md](roadmap-2.md). Three designers proposed it: one for the machines, one for the places and the sound, one for the words. Why things are as they are is in private notes and not in this repository, on purpose. This plan says what is seen and heard, and nothing about what it means.

**Done when** the three sectors are three steps of one descent. The Upper Yards are a works left running. By the Deep Floor, no machine is held together by anything you can see. Someone who plays a run and is asked a day later what was odd about it names something, and two people name different things. Every fight is as easy to read as it was.

## 1. The rules of it

- **Play first.** Warnings, hit circles, muzzles, the colours of bullets, and the outline each kind of enemy is known by stay as they are at every step. Nothing here waits, moves or fires differently, but for the few oddities that say so, and those are always in your favour.
- **It is tidier the deeper you go,** never dirtier. Nothing is wet, stained or grown over.
- **A count that is wrong is out by one,** never by more.
- **Warm light belongs to people and machines.** There is less of it on each floor, until the last of it is the lamp you carry.
- **Nothing remarks on any of it.** No hint, sign, prompt, menu or name mentions what is odd, and no text explains it.

## 2. The machines

Each kind is met at one of three stages, by sector (`stage`), with no new kinds and no more triangles than now.

| Stage    | Sector       | What is seen                                                                                                                                         |
| -------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `worn`   | Upper Yards  | Panels missing, paint chipped to steel, rust in the recesses, one lamp of a pair dead, one foot that drags                                           |
| `mended` | Middle Halls | Every panel is back, some of them wrong: a leg from another kind, one thing too many, one gap. When you stand still, everything that idles stops too |
| `loose`  | Deep Floor   | Clean, square and exact. Plates keep their places with nothing drawn between them, and carry no lean, bob or shake                                   |

- Each of the nine kinds has one thing of its own at each stage it is met at, and stops, arrives, looks and comes apart in its stage's way.
- **`glass`:** a dark face with small far lights behind it and a thin pale edge. It moves against the view and not with the machine. One material, in machines, floors and skies.
- **The six bosses** change with their phases in the same way: something drops off, something is seen behind it. Each has something it does when it has nothing to do, which is played out in full once you have lost.
- **Held by tests:** at every stage a kind overlaps its own outline by at least 0.2 more than any other kind's; hit circles, muzzles, warning lamps and the panels of elites do not move; a replay is the same at every stage; the present budgets.

## 3. The places

- **Upper Yards:** lamps on the wall posts, three in four of them lit. **Middle Halls:** rooms with the same machine in them again and again, and a lit gallery with one pane dark. **Deep Floor:** the cracks between the stones are open, and there are small far lights a long way down. You walk over them as you would over any floor.
- Loose things lie in rows. A room you come back to has been put in order.
- **What a scene sees over the walls:** a sky for each sector and one from the ship, behind the title and under the launch bay's hatch. It is drawn only in scenes, so it costs a fight nothing.
- **Held by tests:** no light in an opening is over 0.03 in luminance in a fight, so every bullet stays at least 3 to 1 against it; no opening is wider than 7 px; nothing that lies about has a ring, or a colour of the bullets or the warnings, or is over 3 px high.

## 4. Oddities

Small things that happen in a room now and then, once, which no text mentions. They are data (`src/data/oddities.json`), dealt by the seed: about one or two in the Yards, and three on the Deep Floor. More come with more exposure.

- Most only show or sound, are dealt outside the simulation, and change no run. A few touch the simulation, have a stream of their own, and never cost you anything you would not have lost.
- None in a boss's room, in the first three rooms of a first run, or during a scene.
- The debug panel lists them and can call one up.

## 5. Sound

- **Each sector's drone** has its own pitch, and is steadier and emptier than the one above it. The Yards have wind, the Halls a mains hum, the Deep Floor neither.
- **Each sector's music plays a little less loosely** than the one above. A boss's last phase has a score of its own.
- **Silence is used on purpose:** through the door to a boss, and after it falls.
- On the Deep Floor, sounds the game knows are coming (a door that will lock, a wave, a lift, a boss's change) are heard a moment before.
- A foe's shot and its warning keep one sound each, on time, always.

## 6. The words

- **The launches** are revised. The first gives a plain job. Forty sets, seventeen of them odd.
- **Transmissions:** a line or two from Control as you land in a sector and as a boss arrives. The first time you reach a place it always plays, and after that by chance. It never lasts into a fight.
- **The codex** gains a note or two on each machine, boss and Veil-touched part, as you go deeper and meet it again. The first line stays a plain account of how the thing fights. A boss's page opens when you have met it, not only once it has fallen.
- One short list of conditions (`needs`), read from the record, serves all of these. The ways down (Phase 14) will use it for its starting builds and soundings.

## 7. How it is built

1. The stage, `glass`, and the sheet of all nine kinds at play size on the three floors. Your own mech is measured before and after: no more than 3% dearer.
2. The skies, and the openings in the floor.
3. The nine at each stage, the Deep Floor's first.
4. The dressing of the rooms, and the oddities.
5. The bosses' phases, idling, entrances and ends, with the scenes of Phase 11.
6. The words and the sound, beside the rest.

## 8. Tested, and asked

- Unit tests for everything held above, and for the data: ids once each, every condition known, a plain launch for each ending, a named speaker for every line.
- Pictures of each kind at each stage, in its own sector, during a fight, at 1280 by 720.
- **For a playtest:** a day after a run, "Did anything odd happen?" And: "What do you think is going on?" If several people give the same answer and are sure of it, it says too much.
