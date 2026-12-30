# Phase 7 plan: fights you can read

Approved 30 Dec 2026 under the standing approval in [roadmap-2.md](roadmap-2.md).

**Done when** you can see what you are shooting while you shoot it, a boss arrives and falls as one, each elite shows what it does, and someone new is told the rules when they matter.

## What you shoot

- **A hit lights the edges and the plates that face the shot,** and leaves the shading alone. Flashes have a shortest gap between them, and are weaker on bosses, so a boss under steady fire is tinted in under a third of frames. A spark at the point of impact carries the hit. The flashes setting still turns them off.
- **Each elite trait has a sign of its own, by shape and motion:** a thick double ring for plated, a crackling one for overcharged, streaks behind for swift, and a broken ring that beats faster as its health falls for volatile. Its name shows for a moment as it arrives. No new colours, so that colour-blind players can tell them apart.
- **The third boss is told apart from your own mech** by its finish, and by seams and an eye that change with its phase.

## Bosses

- **A boss arrives in view.** It is set down where you can see it, warms up for 1.8 s, and a card gives its name. It neither fires nor is hurt until then.
- **A boss falls for 1.8 s.** Its bullets vanish as it dies and what it called in falls with it, so nothing can hurt you meanwhile. The body breaks up in a chain of bursts and leaves a wreck. Then come its parts, the open doors and the lift.
- **Your own mech breaks up too,** in the time the run already takes to end.

## The room

- **A locked door is a thin strip of light in a fight,** and brightens as you walk up to it, so that the brightest thing on the screen is not a wall.
- **Your mech carries small warm lights:** thrusters, and a muzzle that glows with the heat bar.
- **Dropped parts show their tier by the ring's form:** one line for civil, two for military, a broken ring for prototype and a wavering one for Veil-touched, with a faint column of light over the last two. A part is thrown from the wreck and lands. It is drawn larger, and its name shows when you are near.

## Words

- **The HUD is about half as large again,** on a dark backing, and the three sizes in the settings start from there.
- **A part that goes offline says so:** "LEFT ARM OFFLINE", by its mark.
- **The bay says "Take one of three",** and the lift warns when parts are left on the sector's boss room floor.
- **The summary says what destroyed you.** The simulation keeps what last hit you: its kind, and whose it was.
- **How to play** is a page in the title and pause menus: the aim of a run, what offline means, heat, and every key with what it does.
- **Hints** gain three: the aim of a run in the first room, offline parts, and the lift.
- **The refit bay explains itself:** a line for each tier, what being over the weight limit costs, and no words cut short or lying over each other at 1280 by 720.

## Tasks

| Task                | Files it owns                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| 1. Simulation       | `src/sim`, `src/data/enemies.json`, `enemyTuning.ts`, `runTuning.ts`, `src/save`                   |
| 2. Enemies and hits | `skinShader.ts`, `enemyActor.ts`, `enemyBody.ts`, `telegraphs.ts`, `src/models` of enemies, sparks |
| 3. Room and mech    | `doorActors.ts`, `doorLight.ts`, `mechActor.ts`, `salvageActors.ts`                                |
| 4. HUD and hints    | `src/game`: `HudScene.ts`, `runHud.ts`, `hudLayout.ts`, `hints.ts`; the HUD's tuning               |
| 5. Menus and bay    | `src/menu`, `src/bay`, `src/codex`                                                                 |

They are built side by side, then joined, reviewed and measured.
