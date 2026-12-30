# Phase 8 plan: choices

Approved 30 Dec 2026 under the standing approval in [roadmap-2.md](roadmap-2.md).

**Done when** a fork asks a real question, an elite room is a gamble you may turn down, no two runs hold quite the same fights, and going near a bullet can be worth it.

## A prize on every door

- **Each fight room has a prize, rolled from the seed as the map grows,** and always pays it. Before, every fight paid alike, by chance.

| Prize   | Weight | What it pays                                                                                               |
| ------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| Arms    | 30     | A part for an arm                                                                                          |
| Frame   | 20     | A core or legs                                                                                             |
| Systems | 20     | A part for the head or the back                                                                            |
| Repair  | 20     | One offline part works again, and two pips more than a cleared room mends. With nothing offline, every pip |
| Cache   | 10     | Two parts for different slots, for a fight with one wave more                                              |

- **The map and the door show it** by a shape of its own, so you know before you go. The doors out of one room lead to different prizes where they can.
- **One of the first fights of a run pays an arm.** A second arm changes a run more than anything else, and some runs went without for a whole sector.
- **Maps branch more:** `run.mapBranch` from 0.35 to 0.8, with 6, 7 and 7 fights to a sector. The shortest way to the boss is then about three fights, so the rest are yours to take or leave.
- The chance of a part from a cleared room, and the rule that saved a dry run, both go. Kills still drop parts now and then.

## Elite rooms

- **Every sector has one,** and it is harder than a plain fight: each has another wave.
- **It pays a choice:** two parts for different slots, laid out as a salvage bay's are, so fitting one takes the other away.

## Fights that build up and differ

- **Each fight has a grade from 1 to 3.** Rooms near the start get low ones and rooms near the boss high ones.
- **A wave can name several kinds of enemy and a range of counts.** Which come is drawn from the seed, the sector and the room, so Continue brings back the same fight.
- **A cache's fight has its last wave twice,** drawn afresh the second time.
- **Four more fights for each sector,** two of them with three waves. No fight holds more than three kinds at once, as before.

## Grazing

- **A bullet that passes within 18 pixels of your hitbox without touching it sheds 4 heat,** about one shot, and takes 150 ms off your back part's recharge. Each bullet counts once, as it begins to move away.
- Phantoms, resting mines, and any time you cannot be hit do not count, so a dash through a wall of bullets pays nothing.
- It shows as a small spark and a quiet tick, and the summary counts them.

## Heat, and numbers that were wrong

Each was measured with the bot. The aim is that no part is worse than another in every way.

- **Easing off before the limit must beat holding the trigger.** Now it never does, since the lock cools faster than anything you can do. The aim is 15% more damage for one who eases off.
- **Cold core:** 85 heat, cools 36 a second at once. It was 13% under the core you start with.
- **Null core:** a pip for every 100 heat past the limit, not 60, and a limit of 140.
- **The Paragon's charge and lance do 1 damage,** not 2. They dealt 91% of what it does.
- **Charge lance** 14 at full charge, not 10. **Spotter drone** 5 shots a second, not 3. **Scattergun** 8 pellets, not 6. **Quad legs** shield their dash for 100 ms. **Siege legs** walk at 195 and dash every 1.2 s.

## Tasks

| Task                      | Files it owns                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| 1. Prizes, maps, elites   | `map.ts`, a new `prizes.ts`, `run.ts`, `loot.ts`, `salvage*.ts`, `sectors.json`, `loot.json` |
| 2. Fights                 | `waves.ts`, `encounters.json`, `runSchemas.ts`, `runContent.ts`                              |
| 3. Grazing, heat, numbers | a new `graze.ts`, `heat.ts`, `bulletStore.ts`, `parts.json`, `patterns.json`, `enemies.json` |
| 4. What you see and hear  | `runMap.ts`, `runHud.ts`, `hints.ts`, door signs, the graze's spark and tick, `src/menu`     |
