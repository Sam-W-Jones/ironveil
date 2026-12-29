# Phase 5 plan: the Veil, the codex and saves

Approved 29 Dec 2026 under the standing approval in [roadmap.md](roadmap.md).

**Done when** the strongest parts in the game cost you your certainty about what is on the screen, the game remembers what you have found and where you had got to, and each sector is lit like a place of its own. No text says why any of this is so: descriptions say what a thing does and nothing more.

## Exposure and phantom bullets

- **A Veil-touched part adds exposure.** Each has a number from 1 to 3 in `parts.json`, and the build's exposure is their sum. The bay shows it beside weight, and only when it is above zero.
- **Exposure mixes phantoms into enemy volleys.** Each volley has a chance, growing with exposure, to be doubled by a phantom one turned a few degrees from it. The chance comes from the run's own random numbers, so a seed still plays the same.
- **A phantom looks like a bullet and does nothing.** It passes through you and through cover.
- **It must always be possible to tell.** A phantom has a dark middle where a bullet has a white one, it fades in and out about twice a second, and it throws no light. The difference must be plain in a still picture at 960 by 540, and the readability test holds it to a contrast. Reading it costs attention, never luck.
- **Phantoms can be turned plain** in the settings (Phase 6): drawn at a quarter strength.

## Veil-touched parts

Six, one for each kind of slot and a second arm. Each breaks a rule the others keep.

| Part         | Slot | Exposure | What it does                                                                             |
| ------------ | ---- | -------- | ---------------------------------------------------------------------------------------- |
| Null core    | Core | 3        | Never overheats: heat past the limit costs armour, a pip at a time, instead of your guns |
| Slip legs    | Legs | 2        | The dash goes through cover, and ends clear of it                                        |
| Echo carbine | Arm  | 1        | Every volley is fired again half a second later, from where you fired it                 |
| Hollow lance | Arm  | 2        | Its shots pass through walls and cover, and through everything they hit                  |
| Second sight | Head | 1        | Phantoms are shown plainly, and every bullet's path is drawn for its next half second    |
| Stillness    | Back | 2        | Q slows every enemy bullet to a quarter for a second and a half                          |

They come only from elites, bosses and the third sector's stands, at the odds `loot.json` gives.

## The codex

- **One page for each part and each enemy,** with its model turning on the bay's own stage. What you have not met is a dark shape with no name.
- **A part is known once you have fitted it,** an enemy once you have destroyed one. Each page counts how often.
- It opens from the title and the pause menu, which Phase 6 adds. Until then, C opens it between fights.

## Saves

- **`localStorage`, one versioned record,** checked with Zod as it loads. A record that does not pass is put aside under another name, never deleted, and a fresh one begins.
- **Kept for good:** the codex, the settings, the count of runs, the best time and the seeds of the last ten.
- **The run in progress** is saved on entering each room, so closing the page costs you one room at most. Going down removes it. The save is the world as plain data, so a run picked up again plays on exactly as it would have: a test saves, loads and compares the two for a thousand steps.

## Light

- **Each sector has its own:** cool and high in the first, warm and low in the second, almost none in the third, where the light is what you, the doors and the guns throw.
- **Shots light the floor** near them, at medium quality and up.
- **Exposure shows at the screen's edge:** colour drains from the outer part of the picture, more with each point. It never covers a bullet, and a slider turns it off.

## Tasks

1. Exposure, phantoms and the six parts in the simulation, with tests and the run bot.
2. Drawing phantoms, the readability test, the parts' models and effects.
3. Saves: the record, the run in progress, the round-trip test.
4. The codex.
5. Light and the edge of the screen.
6. Browser tests, and a balance pass with the bot.

## Risks

- **Phantoms feel like cheating.** They come only from parts you chose to fit, and the bay says so before you fit one.
- **A save from an older build.** The version number changes with the shape. A run in progress from an older version is dropped, and the rest is kept.
