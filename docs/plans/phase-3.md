# Phase 3 plan: a run

Approved 29 Dec 2026 under the standing approval in [roadmap.md](roadmap.md).

**Done when** `npm run dev` opens on a run: three sectors of rooms made from a seed, fights that lock their doors, a salvage bay, a boss room at the end of each sector, a summary when the run ends either way, and another run after it. The same seed and inputs always play the same run. The Phase 1 room still works as `?mode=sandbox`.

## Decisions

1. **A world is one run.** `createWorld` takes `mode: 'run' | 'sandbox'`. In the sandbox `world.run` is null and everything works as it did in Phase 2. A new run is a new world with a new seed.
2. **The map is a graph on a grid.** Each sector's map is grown from the seed when the sector begins: a start, a number of fights, one bay, sometimes an elite room, and the boss at the far end. Neighbouring rooms are joined by a door each way. The boss, the bay and the elite room are always dead ends, so none of them can be walked through by accident.
3. **Rooms are templates.** `rooms.json` holds sizes and cover; any template can have a door in the middle of any wall, so cover keeps clear of those. The map picks templates by the kind of room and never uses the same one twice running.
4. **Doors do not cut the walls.** A mech never leaves the floor's rectangle, so the collision code does not change. An open door is a strip of floor against the wall: walking into it leaves the room. The screen goes dark, the next room is laid out, and the mech stands inside the opposite door.
5. **A fight locks the doors.** It starts a moment after you enter, runs its waves, and ends when the last enemy dies. The next wave comes when the one before is down to a set number of enemies, or after a set time. Then every enemy bullet disappears and the doors open.
6. **Clearing a room mends one pip** (tunable). It never repairs a part. Parts are repaired at the bay, or replaced.
7. **Refitting waits for the fight to end.** In a run, E opens the bay only when no enemy is alive or on its way, and then it shows every part lying in the room, near or far. In the sandbox E still needs a part in reach. This closes the known issue that E was a free pause.
8. **The salvage bay is safe.** Its bench repairs every part and pip once: stand by it and press E. Three parts lie on stands. Fitting one uses up the offer, and the others are gone.
9. **What lies in a room stays there** until the sector ends, so you can go back for a part.
10. **Between sectors** you keep your build and your damage. The boss drops parts and mends half your pips, and a lift takes you down.
11. **Going down ends the run,** and so does beating the third boss. A summary shows the time, the rooms, the kills, the parts fitted and the seed. Enter starts a run on a new seed; R plays the same seed again.
12. **The bosses of this phase are stand-ins:** a large Husk with more health and more patterns. The real three come in Phase 4.

## Modules

- `src/data/rooms.json`, `sectors.json`, `encounters.json`, with Zod schemas, checked against each other on load: every encounter names enemies that exist, every sector has a template for each kind of room it uses.
- `src/sim/map.ts`: grows a sector's map. Pure: a seed and a sector in, rooms and doors out.
- `src/sim/run.ts`: where the run is, moving between rooms, the bay, the end.
- `src/sim/waves.ts`: runs a room's encounter through the spawner.
- `src/config/runTuning.ts`: the numbers, in the panel with the rest.
- `src/stage`: door frames that show locked, open and which way you came; the bench and the stands; the lift; a colour for each sector's floor.
- `src/game/HudScene.ts`: a small map, the boss's health, the wave.
- `src/ui/summary.ts`: the end of a run.

## Tasks

1. **Data and schemas:** eight or more rooms, three sectors, a dozen encounters from the Husks there are.
2. **The map.** Tests over a thousand seeds: every room can be reached, each kind appears the right number of times, the boss is farthest.
3. **The run:** doors, waves, clearing, moving, the bay, the lift and the end. A test bot plays whole runs from many seeds and always reaches an end.
4. **The picture:** doors, bench, stands, lift, sector colours, the dark between rooms.
5. **HUD and summary.**
6. **Browser tests:** a run through to a cleared room and out of a door, the bay, the end and a new run.

## Risks

- **Moving between rooms can feel like waiting.** The dark is short and tunable.
- **Endless fights.** If the last enemy hides behind cover the fight drags. Enemies always walk to you, and the bot test times every fight.
