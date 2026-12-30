# Phase 13 plan: the ways down

Asked for by the human on 30 Dec 2026, and approved under the standing approval in [roadmap-2.md](roadmap-2.md). The finishing phase is now Phase 14.

**Done when** the game has something to find out that takes many runs: a sealed way in every sector, a boss behind each that nothing in the game announces, and a record of questions that grows and is never answered. A player who never notices any of it still has a whole game.

## 1. The rules of it

- **What lasts is where you can go, what can be found, and what you have noticed.** Never a number: no run is easier because of an earlier one. That was decided in roadmap 2, and it stays.
- **Each step needs a run of its own.** What you bring back works from the next launch on, so nobody finds everything in one night.
- **Nothing is explained.** The game shows, and Control remarks. No text says what any of it means.
- **Nothing is hidden without a sign.** Everything here can be found by someone who looks: a seam in a wall, a line in the codex, a gap on the map.
- It works at every threat level and with every build. A run from a typed seed can use what you have, but brings nothing back, as with its records today.

## 2. What you bring back

Four keepsakes, each from the first time something falls. You do not fit them. They hang in the launch bay, where you see them before every run, and each opens one way.

| Keepsake   | From                                    | It opens                                   |
| ---------- | --------------------------------------- | ------------------------------------------ |
| Gate plate | The first Middle Halls boss to fall     | The sealed way in the Upper Yards          |
| Bell       | What waits at the end of the Yards' way | The sealed way in the Middle Halls         |
| Black lamp | What waits at the end of the Halls' way | The sealed way in the Deep Floor           |
| Fourth pin | What waits at the end of the Deep's way | A hatch beneath the last lift, after a win |

So the shortest path is five runs, and most people will need many more.

## 3. The sealed ways

- **From the very first run, one wall in each sector has a seam in it:** a door that is not on the map, in one of the sector's plain rooms, drawn by the seed. Walk up to it and it says only that it is shut. Once you have seen one, the map marks the room.
- **With its keepsake it opens,** and each asks one thing more of you:

| Way          | What it asks                                                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upper Yards  | Nothing more. It is there to teach what a seam is                                                                                                        |
| Middle Halls | You must carry enough exposure to be let through: at least 3                                                                                             |
| Deep Floor   | It takes one of the parts you have fitted, your choice. If you win, the part comes back with both its upgrades, which no other part in the game can have |

- **Behind it:** two rooms and a boss. They are the sector's own rooms, seen wrong: turned over, lit from the wrong side, their cover standing where it should not. No armour mends in there, and there is no way back until it is over.
- **Its boss opens a lift too.** So a way is also a route: you may go down by it and never meet the sector's own boss, or go back for both and be paid twice.

## 4. What waits

Harder than the bosses of the sector by about a third, and each with a cutscene of Phase 11.

- **Upper Yards: the Kestrel.** Your mech, as it was when you last lost it: the same parts, their upgrades, your paint gone dull. It fights with those weapons, dashes as those legs do, and uses what is on its back. A new player's Kestrel is a plain one, and a good player's is a horror of their own making.
- **Middle Halls: the Assembly.** Nine frames in ranks, which move as one. One lamp is lit among them, and passes from frame to frame. Only that one can be hurt, and only its shots are real.
- **Deep Floor: the Sump.** It is never seen whole. The floor of its room is open in places, and what is under it reaches up: lamps, hands, a barrel, a mouth. You fight whichever part of it is out.
- **Beneath: a room.** It has no fight in it. It ends the run, and it counts as a win of its own.

Each of the three drops a strange part (Phase 12) the first time it falls, always the same one, and after that one of its own short list, now and then.

## 5. What opens as you go

- **Strange parts.** Six of the thirteen can be found from the first run. The rest join the loot one or two at a time: three from the bosses above, and four from the soundings below.
- **The second boss of each sector** is met only once the first has fallen, so that a new player learns one at a time, and the sector changes when they have.
- **Starting builds:** one from the Kestrel, with whatever you beat it with, once; and one from the Assembly, which begins with a strange part and very little else.
- **Launches.** Control has a few lines for each keepsake, and for the first drop after each of these.

## 6. Soundings

A page of the codex: a list of questions, each a line or two as the crew would have logged it. There are twelve. Each has three or four lines, which are added one at a time as you do or see particular things, over many runs. Some pay with a strange part, when their last line is written.

- They are also how a player finds the ways: a line may say where the seam in the Halls is warm, or when.
- **A sounding never closes.** Its last line is another question.
- The lines are data, `src/data/soundings.json`: what each waits for is one of a short list of conditions the record can check (a boss fallen, a part carried to a place, a run lost in a place, a number of launches, an enemy seen while exposed, a room entered with nothing on your back). A new sounding needs no code.

## 7. The record

`src/save/record.ts` gains: keepsakes, soundings' lines, seams seen, which first bosses have fallen, and the build of the last lost mech. Old records keep everything they have: a player who has beaten a boss already has what that boss gives.

## 8. How it is tested

- Unit tests: each condition; each keepsake from the right thing, and working only from the next launch; the map with a sealed way for a thousand seeds; the loot with every state of the record; a Kestrel made from every part there is, upgraded and strange, and a fair fight with each.
- The bot walks the whole path from an empty record to the room beneath, one run after another.
- Browser tests: a seam seen, a way opened, a keepsake in the launch bay, a sounding gaining a line.
- Read by someone who has not seen this plan: what do they think is going on? If they can say it for certain, it says too much.
