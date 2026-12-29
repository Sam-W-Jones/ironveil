# Phase 4 plan: things to fight and things to find

Approved 29 Dec 2026 under the standing approval in [roadmap.md](roadmap.md).

**Done when** a run meets nine kinds of enemy, elites and three real bosses, and finds about 28 parts from loot tables that get better as it goes deeper. A new enemy, elite trait, boss phase or part is a change to data alone, as long as it uses behaviours that exist.

## Enemies

Each asks one thing of the player that the others do not.

| Enemy     | Model                           | What it does                                                                                  | What it asks of you         |
| --------- | ------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------- |
| Husk      | Two-legged gun platform         | Walks at you and stops, bursts and rings                                                      | The basics                  |
| Gnat      | Small floating drone, in groups | Circles you, single aimed shots                                                               | Keep moving, sweep your aim |
| Ram       | Low wedge on two heavy legs     | Lines up, shows a lane on the floor, then charges down it                                     | Step aside, then punish     |
| Sentry    | Tripod with a turning head      | Never moves; turning spirals                                                                  | Use cover, pick your moment |
| Lancer    | Tall and thin, one long gun     | Keeps far off, shows a line for a moment, then one very fast shot                             | Watch the edges             |
| Mortar    | Squat, four short legs          | Keeps its distance; a slow shell that bursts into a ring where it lands                       | Leave the spot you like     |
| Bulwark   | Broad, behind a plate           | Walks at you slowly; its front plate stops your shots, and it turns slowly                    | Get round it                |
| Minelayer | Four-legged crawler             | Wanders, leaving still bullets that last a few seconds                                        | Mind the floor              |
| Warden    | Floating ring round a core      | Keeps behind the others and shields those near it: a shielded one takes a third of the damage | Choose who dies first       |

**Behaviours** are a small set of movers, each with its own numbers in the data: `chase`, `orbit`, `charge`, `stand`, `keepAway`, `wander` and `escort`. **Patterns** gain `windupMs` (the enemy stops and a warning shows before it fires), `homing`, `lifeMs`, and `burst`, the id of a pattern fired where a bullet ends.

## Elites

An elite is any enemy with one trait from `elites.json`: `plated` (twice the health and slower), `overcharged` (fires faster), `swift` (moves faster) or `volatile` (a ring of bullets when it dies). Its orange panels are lit, which nothing else in a fight has, and a ring lies under it. Elite rooms hold two, and pay in better parts.

## Bosses

Each has three phases, by its health. A new phase clears the bullets, holds it still for a second, and changes how it moves and what it fires. Its health is a bar across the top.

1. **Gatekeeper** (sector 1): a four-legged siege walker. Sweeping fans and slow walls of bullets with gaps, then a stamp that sends a ring out from under it.
2. **Loom** (sector 2): a great floating ring. Spirals that turn against each other, Gnats called in, and a phase that fires inward from the edges.
3. **Paragon** (sector 3): a mech like yours, larger. It dashes, fires a lance along a line it shows first, and cuts at close range.

## Parts

Eighteen join the ten, using the reference's remaining shapes. Every one changes how you play.

- **Cores:** Cold core (cools fast, holds little), Bastion core (five pips, heavy, little power), Skirmish core (light, two pips, cooling starts at once).
- **Legs:** Siege legs (carry the most, slow), Sprint legs (fast, short dashes close together), Quad legs (steady: weight never slows them, no invulnerability in the dash).
- **Arms:** Rotary cannon (spins up, then pours), Missile pod (shots that follow), Siege mortar (bursts where you point), Arc blade (a sweep that also cuts bullets down), Bulwark shield (held up, it stops bullets from the front), Spotter drone (fires by itself at whatever is nearest).
- **Heads:** Tracker (your shots bend a little toward enemies), Prospector (more and better salvage), Coolant head (a kill sheds heat).
- **Backs:** Vector jets (a second dash), Razor fins (Q sheds all heat, hurting what is near), Aegis projector (Q raises a shield that takes one hit).

## Loot

`loot.json` gives each source (an enemy, a cleared room, an elite, a boss, the bay's stands) a chance and the odds of each tier, for each sector. Sector 1 is mostly civil, sector 3 mostly military with a fair share of prototype. A part already fitted or lying in the room comes up half as often. The bay's three offers are always for three different slots.

## Tasks

1. **The simulation's behaviours** and pattern options, with tests and the run bot.
2. **Elites, bosses and loot** on top of them.
3. **The parts' behaviours,** with tests.
4. **Models** for eight enemies, two bosses and the quad legs; the Paragon wears the mechs' own kit.
5. **Showing it:** lanes, lines, shields, plates, the blade's sweep, the boss's bar, elite rings.
6. **Encounters** for three sectors that bring the enemies in a few at a time.
7. **Sound** for the new weapons and warnings.
8. **Browser tests** and a balance pass with the bot.

## Risks

- **Too much on screen.** Each encounter mixes at most three kinds, and the bullet total in a fight is measured by the bot.
- **Colour.** Warnings are amber, elites orange, shields pale blue. Pink and cyan stay with the bullets, and the readability test covers every new colour.
