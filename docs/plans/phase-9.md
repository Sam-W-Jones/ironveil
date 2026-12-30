# Phase 9 plan: places

Approved 30 Dec 2026 under the standing approval in [roadmap-2.md](roadmap-2.md).

**Done when** a picture with the HUD cut off tells you which sector it is, no two rooms of a run are laid out alike, some of what you hide behind gives way, and a room shows that a fight was had in it.

## A look for each sector

The aim stays the refit bay: dark, lit from above, metal you could touch. The floor there is smooth, with one soft pool of light and hard shadows on it. Ours was plates in rows, which read as brickwork.

| Sector       | Floor                                                                   | Cover                                               | Walls                                     |
| ------------ | ----------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------- |
| Upper Yards  | Poured concrete: large slabs, worn painted lanes, a drain               | Freight: containers, stacked crates, a loader's bed | Corrugated sheet between heavy posts      |
| Middle Halls | Steel deck: long plates that run one way, rails let into it, oil stains | Machines: presses, tanks and pipes                  | Panels with pipes and a lit gallery strip |
| Deep Floor   | Dark stone, close to polished, cracked, with old cable runs             | Blocks cut from the rock, and dead consoles         | Rough rock behind ribs                    |

- **The floor is quieter than anything on it.** Every seam and mark is within a set contrast of the floor round it, and a test holds that. Bullets come first.
- **Cover keeps its lid,** as wide and deep as the block the simulation knows, in every sector. What changes is what stands under and on it.
- **It is data:** a sector names its set in `sectors.json`, and a set is a floor and two lists of forms.

## Layouts

- **Ten more, none of them even on both sides,** with 8 to 14% of the floor under cover. The twelve there were are mostly symmetric.
- **Each room of a map is turned over by the seed:** left to right, top to bottom, both or neither.
- Every layout is checked as before: each door clear, each place a mech stands clear. And now too: no pocket a mech cannot walk out of, and no gap an enemy can get stuck in.

## Cover that breaks

- **Crates.** A layout may have some: they stop shots like any cover, take damage from both sides' shots, show it in two steps, and break after about 60 damage. Shells and charges break them at once.
- What was behind one is open from then on: for you, for them, and for their way round it. They stay broken when you come back.
- They hold nothing. A room full of boxes to open would slow every fight.

## Marks a fight leaves

- **Scorches** where shells land and machines die, **plates and shards** that stay where they fall, and **chips** where shots hit cover.
- They are drawn in one batch with a cap, the oldest fading out, and never brighter than the floor's own marks. They go when you leave the room.

## Tasks

| Task                                        | Files it owns                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1. Floors and walls                         | `floor.ts`, `floorLook.ts`, a new `floorKinds.ts`, `sectorLight.ts`, `blocks.ts` for the walls |
| 2. Cover sets and crates' look              | `roomModel.ts`, new `coverForms*.ts`, `crateActors.ts`                                         |
| 3. Layouts, flips, crates in the simulation | `rooms.json`, `roomSchemas.ts`, `map.ts`, `room.ts`, `arena.ts`, a new `crates.ts`, `flow.ts`  |
| 4. Marks                                    | a new `scars.ts`, `effects.ts`, `sparks.ts`                                                    |
