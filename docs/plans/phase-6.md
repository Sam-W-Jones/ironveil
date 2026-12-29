# Phase 6 plan: a game you can hand to someone

Approved 29 Dec 2026 under the standing approval in [roadmap.md](roadmap.md).

**Done when** someone who has never seen it can open the page, find out how to play, change what they need to, and play a run with either a keyboard and mouse or a controller.

## Menus

- **Title:** the mech on the bay's stage, the name, and a short list: Continue (when a run is saved), New run, Codex, Settings. New run asks for a starting build once you have more than one, and takes a typed seed.
- **Pause:** Esc or Start. It stops the simulation. Resume, Settings, Codex, End the run.
- **Settings,** saved: volume for all, effects and music; quality; screen shake; flashes; the edge of the screen; plain phantoms; bullet colours; how large the HUD is; keys.
- **All of it works by mouse, keyboard and controller,** with one thing in focus and the focus always in sight. The menus are HTML, as the bay is, so screen readers can read them.

## Starting builds

Three, each a different way to play: the light and heavy presets from Phase 2, and the plain one the game starts with. The light one opens with the first boss, the heavy one with the second.

## Controller

- Left stick moves, right stick aims, triggers fire the arms, a bumper or A dashes, X acts, the other bumper is Q.
- **Aiming by stick** puts the pointer a fixed way from the mech along the stick, and a small pull toward an enemy near that line, which a slider sets and can turn off.
- The game follows whichever you used last, and prompts show that one's buttons.

## First-run hints

Five short lines, each shown when it first matters and gone once you have done it: move, fire, dash through bullets, E at a part, Q with a back part. Kept in the save. No tutorial room.

## Accessibility

- Bullet colours: three pairs, each tested as the usual one is for contrast and for being unlike everything else, one of them made for red-green colour blindness and one for blue-yellow.
- Flashes and shake can be turned off, and start off when the system asks for less motion.
- An assist: enemy bullets at 100, 85 or 70% speed. It marks the run's summary and nothing else.

## Music

Made in the page by the same Web Audio code as the sounds, so there are no files and no licences. Three layers on one clock: a pulse, a bass line and a high part. The room decides which play: one when quiet, two in a fight, all three for a boss. Each sector has its own scale and speed.

## Balance

The bot from Phase 3 plays a hundred seeds with each starting build, and the numbers go in the log: how long rooms and bosses take, how many parts turn up, what kills it. The aim is a run of 15 to 25 minutes, with no fight over 90 seconds and no boss under 40. The bot does not judge fun; the human does.

## Tasks

1. The menu layer, title, pause and focus.
2. Settings and their save, with the keys.
3. Controller.
4. Hints and starting builds.
5. Accessibility.
6. Music.
7. Balance, browser tests of a whole run, and the playtest list.
