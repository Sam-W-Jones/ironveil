# Rooms with something in them

Asked for by the human on 30 Dec 2026: "a strategy to make the rooms more interesting in terms of texture and flavour". It belongs to Phase 13 for the plant's three sectors, and to Phase 14 for the city and the way to the elevator.

## What is wrong now

A room today is one floor from wall to wall, a few boxes and a wall round it. Two rooms of a sector differ only in where the boxes stand. The floor is quiet, which the bullets need, but it is equally quiet everywhere, and nothing says what the room was for.

## The rule

**Every room was for something, and something happened there.** All that is drawn in it follows from those two:

- **A purpose** says what it was: a loading dock, a canteen, a pump room. It gives the floor its parts, the walls their fittings, the cover its form, the room its lamps, its one movement and its sound.
- **An event** says how it was left: packed up in a hurry, flooded, fought over, stripped for parts, never opened. It moves, breaks and adds to what the purpose put there.
- Purposes and events are data and are drawn from the run's seed, so that one layout can be many rooms. A run never deals the same purpose twice in a sector.
- **Nobody explains it.** There is no text to read and nothing to pick up. A player who looks sees a table laid for six with one chair pulled out, and a player who does not has lost nothing.

## Seven layers, large to small

1. **The floor has parts.** Two or three grounds meet in every room, such as plate and grating, tile and bare concrete, or a road and its kerb. Their edges run with the room's use: a bay, a lane, a wet corner. This is what is seen first at the size of the whole screen, and what is missing most now.
2. **Wear shows the way.** It is worn from door to door and round what was worked at, and clean where something stood for years and is gone.
3. **One large thing to remember it by.** A turntable in the floor, a hanging crane, a wall of lockers, a tree. A player can say "the room with the ...".
4. **Edges are rich.** Most of the detail stands within 90 px of a wall or against cover, where fewer bullets are read: pipes, boards, racks, basins, cables, signs.
5. **Loose things lie in groups,** with a cause: spilled from that shelf, blown to that wall. They are never sprinkled evenly.
6. **A light of its own, and one thing that moves.** One lamp or window that belongs to the purpose, and one small movement: a fan, a drip, a swinging sign, steam from a joint.
7. **Something of the next room.** What leaves by a door goes on beyond it: a pipe, a cable, a set of tracks, a trail. Rooms next to each other are joined by it.

## It answers you

- Your thrusters blow light things about, and a dash clears a path through them.
- Lamps swing when something bursts near them. Glass and crockery break where shots land. Water shows rings.
- What a fight does to a room stays when you come back, as marks and wrecks do now.

## The same rooms, further on

The kinds of room come back in later sectors, and are not quite as they were. How they change is part of Phase 13.

## Bullets come first

- **The middle of a room stays calm.** Large, quiet shapes may cross it, and fine detail may not. How loud a place may be goes by how far it is from walls and cover.
- Nothing that lies about is a disc or a ring, or wears a colour of a bullet, a warning, a door or salvage. Nothing loose is over 3 px high, and nothing that looks solid can be walked through.
- `tests/e2e/floor.spec.ts` measures how busy and how bright the floors are. It goes on doing so for every purpose, and gains a measure for the middle of a room alone.
- Under high contrast and at low quality the grounds stay and the small things go.

## Cost

- Grounds, wear and marks are painted once into the floor's picture as a room loads. Fittings join the wall's mesh. Loose things are one batch, and only those near you or a blast move.
- At most four more draws in a room, and no more than 60 ms more to load one.

## Steps

1. **The system, with three rooms of the Upper Yards** made whole, to be judged beside today's.
2. Six to eight purposes and four or five events for each sector of the plant.
3. The same for the city's sectors and the way to the elevator, along with their layouts.
4. Rooms that answer you.

## Questions for the playtest

- After a run, which rooms can you describe?
- Did anything on the floor ever look like something to dodge or to pick up?
- Can you tell which way you came in?
