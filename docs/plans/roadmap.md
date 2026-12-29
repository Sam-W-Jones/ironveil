# Roadmap: from Phase 2 to a finished run

Written 29 Dec 2026. On that day the human handed over every decision for a long unattended build, so the plans from here on are approved by Claude, not by the human. Each choice is still logged in `docs/decisions.md`, and each phase still ends with a list of what to playtest. Feel is still the human's to judge: nothing here claims it.

## What the human decided on 29 Dec 2026

1. **The look:** the refit bay and combat both move to 3D, matching the refit bay reference page (black studio, graphite mechs, one hot orange). This approves `three` and two open-licence fonts, Montserrat and Barlow Condensed. Phaser still draws the bullets and the HUD on top.
2. **The private docs** (`docs/handover.md`, `docs/design.md`) are not available to this build. Phases 3 to 6 follow the public plans. Story stays out: part and enemy descriptions say what a thing does and nothing more.
3. **Pushing:** work goes to `claude/pensive-fermi-7449ur`. `main` moves only when a phase is finished and CI has passed on the branch, so the live site always holds the latest complete phase.
4. **Phase 2 is approved,** with parts as health kept.

## The phases

| Phase | What it adds                                                                                             | Plan                                        |
| ----- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 2b    | The 3D look: mechs, room, effects, the refit bay and the HUD                                             | [phase-2b.md](phase-2b.md)                  |
| 3     | A run: sectors made of rooms, doors, waves, salvage bays, an end                                         | `phase-3.md`, written when Phase 2b is done |
| 4     | Loot tables and tiers, about 26 parts, nine enemies, elites and three bosses                             | `phase-4.md`, written when Phase 3 is done  |
| 5     | Veil-touched parts, phantom bullets, the codex, saves, lighting and filters                              | `phase-5.md`, written when Phase 4 is done  |
| 6     | Title, pause and settings menus, controller support, first-run hints, accessibility, music, balance pass | `phase-6.md`, written when Phase 5 is done  |

## The game these phases build

- **A run is three sectors.** Each sector is a small map of rooms made from the run's seed: a start, fights, one salvage bay, an optional elite room and a boss at the far end.
- **A fight locks the doors** until its waves are dead. Clearing a room opens them and leaves salvage.
- **Refitting happens between fights.** In a cleared room, E opens the bay on every part lying in the room, so you browse them as the reference page does. This closes the "free pause" listed as a known issue: with enemies alive, E does nothing.
- **A salvage bay is a safe room.** It repairs what is offline and offers three parts, of which you take one.
- **Going down ends the run.** A summary follows, then a new seed.
- **The Phase 1 room stays** as `?mode=sandbox`, endless Husks and all. It is where the older browser tests run and where a pattern or part is tried alone.

## How the work runs from here

- **An orchestrator and helpers.** One session plans, sets the interfaces between modules, reviews and commits. Helpers build tasks that do not touch the same files, on the model that suits the task: the strongest for rendering and review, lighter ones for well-specified features, content and paperwork.
- **The old rules stand:** `src/sim` stays plain and seeded, content stays data, every tunable number shows in the panel, lint and tests pass before each commit, and `docs/log.md` and `docs/dev-handover.md` move with the work.
- **Frame rate:** this machine has no graphics card, so `frame-rate.spec.ts` cannot be judged here. The CI work check still runs, and the 59 fps check waits for the human's RTX 3060.
