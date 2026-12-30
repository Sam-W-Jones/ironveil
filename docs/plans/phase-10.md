# Phase 10 plan: reasons to return

Approved 30 Dec 2026 under the standing approval in [roadmap-2.md](roadmap-2.md).

**Done when** a win opens something harder that plays differently, a second copy of a part can be worth taking, and you do not know which boss waits at the end of a sector.

## Threat levels

- **Eight of them, each adding one rule to those before.** Winning at one opens the next, for the build you won with. You pick any that is open when you start a run. They are data, in `threats.json`.

| Level | Adds                                                  |
| ----- | ----------------------------------------------------- |
| 1     | The last wave of every fight holds an elite           |
| 2     | Enemies rest a fifth less between attacks             |
| 3     | Only every second cleared room mends a pip            |
| 4     | Elites have two traits                                |
| 5     | Enemies have a fifth more health                      |
| 6     | A salvage bay's bench repairs parts, and no pips      |
| 7     | Bosses reach their next phases sooner, at 75% and 45% |
| 8     | Enemy bullets fly 15% faster                          |

- **A rule changes what you do before how much you hurt,** which is why speed comes last.
- The New run screen says what each adds, the pause menu and the summary say which one you are at, and the title shows the highest won with each build.
- The assist still works at any level, and the summary still says so.

## Parts with modifiers

- **Some parts you find have a modifier:** a quarter of military ones and half of prototype ones. Civil and Veil-touched parts have none.
- A modified part is made from the plain one as the content loads, so the simulation needs nothing new. The name says it, "Twin autocannon", and the bay shows what it changes.

| Modifier | For        | What it does                                    |
| -------- | ---------- | ----------------------------------------------- |
| Twin     | Guns       | One bullet more a volley, 60% more heat         |
| Piercing | Guns       | Goes through one more enemy, 20% more heat      |
| Seeking  | Guns       | Bullets turn toward enemies, and fly 15% slower |
| Cool     | Any arm    | 30% less heat, and a little heavier             |
| Quick    | Back parts | Ready a third sooner, and heavier               |
| Chained  | Legs       | One dash more, each slower to come back         |
| Plated   | Core, legs | One pip more, and heavier                       |

- The codex keeps one page for a part, and lists the modifiers it has been seen with.

## A second boss for each sector

- **The seed picks one of two,** and each has a room made for it. The map's boss mark does not say which, and the codex counts both.
- The builds that a boss opens are opened by either boss of its sector.
- Three phases each, as the first three have, and one idea each that no other boss has.

### Upper Yards: the Drover

A hauler with a ram for a face. Its danger is itself: it charges from wall to wall, and you learn to stand where it will hurt itself.

- **Phase 1:** three charges in a row, each aimed anew with a shorter warning, right across the room. At the end of the third it is stuck, and stands open for two seconds. Between chains, a slow fan so that you cannot stand still.
- **Phase 2:** what it runs into bursts: a spray of slow bullets comes back off the wall it hit. It breaks crates on its way, and its room has eight.
- **Phase 3:** each charge leaves a trail of still bullets that hang for three seconds, so that its lanes cut up the floor.
- Room: long and open, with two solid piers that stop a charge short, and crates.

### Middle Halls: the Turnstile

A battery on a fixed ring in the middle of the room. It never moves, but it turns, so there is always a safe side and it is always going somewhere else.

- **Phase 1:** two streams, straight out from its sides, sweep round like the arms of a clock at a walking pace. A plate covers its front half, so its open side also goes round: you must keep up with it to hurt it.
- **Phase 2:** three streams, and every few seconds a warning, then they turn back the other way.
- **Phase 3:** its plate falls off. Four streams with a gap in each that slides outward, and shells on where you stand.
- Room: nearly square, with four short blocks to break a stream for a moment, set so that none hides you for long.

### Deep Floor: the Twain

Two light machines with one health bar between them. One keeps off and shoots while the other comes close and cuts, and they change places.

- Hurting either hurts both, so you may choose. They fall together.
- **Phase 1:** the far one fires slow, wide fans. The near one lunges, with a lane to warn you. They swap every seven seconds, each with a sign as they do.
- **Phase 2:** as they swap they cross, and leave a line of still bullets between them that hangs for two seconds.
- **Phase 3:** both come close in turn, half a beat apart, and the far one's fans become rings.
- Room: a wide floor with a few low blocks, so that neither is ever long out of sight.

## Late elites

- In the Deep Floor, elites have two traits at any level, and both signs are drawn.

## Tasks

| Task                      | Files it owns                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| 1. Threat rules, elites   | `threats.json`, a new `threat.ts`, `run.ts`, `elites.ts`, `spawning.ts`, `record.ts`          |
| 2. Modifiers              | `mods.json`, a new `mods.ts` in `src/data`, `loot.ts`, bay and codex words                    |
| 3. Bosses: how they fight | `enemies.json`, `patterns.json`, `attacks.ts`, `enemyMoves.ts`, a new `pair.ts`, `rooms.json` |
| 4. Bosses: how they look  | `src/models/forms/machines`, `modelIds.ts`, the fall's pieces, their signs                    |
| 5. Menus                  | `src/menu`, the title, New run and summary                                                    |
