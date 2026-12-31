# Giants

Asked for by the human on 30 Dec 2026: today's bosses serve better as minibosses, and a boss should be gargantuan. This is a part of [phase-14.md](phase-14.md). Three designers proposed it, one for the machinery and two for the giants, and a fourth made one set of six and tried it on a prototype. Why things are as they are is in private notes and not in this repository, on purpose. This plan says what is seen, what you do and how it is built.

**Done when** each of the six sectors ends with one giant that is larger than the screen and is fought piece by piece, a miniboss stands half-way through each, and every attack of each giant can be walked clear of. Someone who has fought two of them can say what they did differently in each.

## 1. The six

| Sector       | Giant         | How it lies              | What you do                                             | How it moves                | Health to break |
| ------------ | ------------- | ------------------------ | ------------------------------------------------------- | --------------------------- | --------------- |
| Outskirts    | **Paviour**   | Before you, wall to wall | Outrun the road that carries you to it                  | It stands, the ground moves | 440             |
| Streets      | **Parade**    | All along one side       | Go where the light is. On red, stand still              | It steps and sits           | 440             |
| Upper Yards  | **Stevedore** | Over you, then under you | Bring it to its knees, climb it, fight on its back      | It walks                    | 660             |
| Middle Halls | **Fettler**   | All round you            | Turn it by walking                                      | When you do, and only then  | 970             |
| Deep Floor   | **Bearer**    | It is the floor          | Keep out from under its clamps, and win your floor back | It bends, slowly, and shuts | 965             |
| Moorings     | **Tender**    | It goes past             | Walk along with it, then stand in front of its barrel   | It passes                   | 980             |

Healths are where the pilot starts, not where it must end. A giant should take 70 to 110 seconds.

## 2. The rules of it

- **First of all it is a bullet hell.** Warnings, hit areas and shots read before anything else. Every hit can be avoided by walking. Nothing hits from outside the view without a sign inside it.
- **Pieces, in stages.** A stage names some of the pieces and asks for all of them, or for all but one or two. **What you leave on stays on to the end,** so you choose your own last stage.
- **A broken piece gives you its place.** Its part of every row of shots falls silent, and its turn becomes a rest.
- **One large blow at a time, and one gun beside it.** A row of shots counts as large.
- **A row shows its gap from its first moment,** on the edge it comes from and on the floor the whole way it will take.
- **There is always something you can hurt,** and something a blade can reach in every stage.
- **The view is wider:** 1152 × 648 px of the room in place of 960 × 540, the same for all six. The picture leans toward the piece that acts, and your mech stays well inside it.
- **Your mech is never lost** behind or under a giant: tall things stand to the north, what comes out over the floor is at most 45 px high, and a round window of dots opens in it over you.
- **No limb is solid.** It strikes, or it passes over.

## 3. Each of them

### Paviour (Outskirts)

A machine as wide as the road is taking up the road, and you stand on it. The ground carries you north at 45, then 60, then 70 px/s.

- **Four drums** cut two lanes at a time. Break any three. Where one is gone its bay stays open, and no shot comes from it.
- **Two burners** run along a rail to stand over you, stop, and lay a strip of fire.
- **The mouth** sends rings. The whole front surges 140 px down the road, and the bays that you emptied push you along without harm.
- Rows across the whole road with one gap, by every stage. Parked cars ride up the road as cover.
- **At the end** its front opens and you go through, on to the road it has laid.

### Parade (Streets)

Nine shop fronts in one row, on legs.

- **Four works:** a grocer that throws, a laundry that spins shots, a post office that fans them, a tram shed that sends the tram across. Break any two.
- **The volley:** one door lights up, and all other fronts fire straight across the street. **In the light of that door you are never hit.**
- **The two end houses** come round and fire along the street, and the light walks from door to door.
- **The crossing house** has three lamps. **On red, whoever stands still is never hit.** Everything in the air goes out before the lamp turns.
- **At the end** the row parts in the middle and lets you through.

### Stevedore (Upper Yards)

- **Two feet** step toward you and come down. Between steps it sets down containers in rows, which stay as cover. Break both feet and it kneels.
- **A ramp** lies in front of you. Take as long as you like. When you are on the deck it gets up, and the yard sinks away below.
- **Two hoists** fire rows along the deck. With one gone the deck leans to that side.
- **The winch-house** rolls along its rail as it walks and the deck sways.
- **At the end** it kneels once more and you walk down.

### Fettler (Middle Halls)

A round table in a square hall, with machine tools on a rail round the walls. **The rail goes round when you walk about the middle, and stops when you stop.** So you choose which tool you face.

- **A drill, a grinder, a saw, a dolly.** Break any three. The nearest acts, then the farthest.
- **Three tools from other giants** take the empty places: a burner, a shutter, a claw.
- **The spindle** in the middle sends a ring inward with one gap, and sprays all but two eighths of the floor.
- **At the end** it mends you.

### Bearer (Deep Floor)

A worn stone floor with six pillars round its edge. The pillars bend.

- **Six clamps.** One leans out over you, stops, and lies down across the floor. While it lies there it can be hurt, by half as much again. A broken clamp's strip is never covered again.
- **It takes a slab away with it** as it gets up. The hole stops feet and not shots, and a dash goes over it. Break the clamp that took a slab, and the slab comes back.
- **All that are left lie down at once,** and you stand between them.
- **The heart,** in a hole in the middle: a beam that turns with you and stops, and rings with two gaps.
- No name on its bar until the first clamp breaks. **After the end** nothing happens for six seconds. Then the floor goes up, and it is the lift.

### Tender (Moorings)

A ship 2,700 px long goes by the edge of the last deck.

- **Two mounts, the boats that lower machines, the screws.** Break any three. With the screws gone it goes at half its speed. It turns back rather than carry the last of them out of your reach.
- **The broadside:** rows whose gap goes along with the ship.
- **It comes back with its other side to you.** Two stays hold a barrel. Pods come straight down on to their shadow and stay as cover.
- **The barrel** turns to face you. Seven rings light one after another, and a pod crosses the deck. The lane it takes is shown, and is also the best place to hurt it from.
- **At the end** it goes straight up, and the run's last scene follows.

## 4. Minibosses

| Sector       | Plain fights before and after | Miniboss             | Health, first try |
| ------------ | ----------------------------- | -------------------- | ----------------- |
| Outskirts    | 2, 1                          | Gritter              | 170               |
| Streets      | 2, 2                          | Conductor            | 180               |
| Upper Yards  | 2, 2                          | Gatekeeper or Drover | 180, 180          |
| Middle Halls | 3, 2                          | Loom or Turnstile    | 240, 250          |
| Deep Floor   | 3, 2                          | Paragon or Twain     | 200, 220          |
| Moorings     | 2, 1                          | Plumb                | 210               |

- **25 to 30 seconds each,** with one change in place of two: how it begins and how it ends today. The Loom no longer calls machines.
- **A room of its own kind,** at the far end of a map's first half. The second half grows from there. Tried on 2,000 maps for each sector: every one could be made, and in none can the miniboss be walked round. **The plant's maps for a given seed change with it,** so that line in phase-14.md section 2 goes.
- It locks its doors until it falls, pays one part from two, and mends what a plain fight mends. A giant pays two parts and mends half.
- Two signs on the map, told apart by their outline. The last three seconds of the entrance it has now.
- Starting builds are earned from giants, by sector. Whoever has one keeps it.
- **Until a giant is ready, a miniboss of its sector stands at the end,** at full health.

## 5. Sound

- One loop for each giant, on the beat of the sector's score. A piece that breaks takes a part of it out.
- **A gap can be found by ear:** a tick for each lamp that goes out over it, from its side.
- In the Parade's volley the music stops and the lit door's bell rings on. On red there is one click and then only the shots.
- No giant has a voice.

## 6. How it is built

- **A giant is one owner and up to 16 pieces.** The owner has joints and turns. Each piece is an enemy with an outline (a circle, a capsule or a box that turns), so shots, blades, homing and drones find it as they find any other.
- **It is data** (`src/data/giants`): joints, pieces, stages, turns made of beats, rows of shots, blocks, and ground that moves. Zod checks it.
- **Marks are worked out from the pose to come,** and never placed by hand.
- **What the data can say:** a joint that slides to you and then stops; a joint that goes along a path, by time or as you walk; a row with gaps, along a line or a ring; a blow that stays; blocks that are left behind, and that go when a piece breaks; ground that carries you; an edge that pushes you; a stage that ends when you have stood somewhere.
- **Limits:** 16 pieces, 24 blocks, a sign of 600 ms at the least, 60,000 triangles, 28 draw calls, half that on low quality.
- New numbers are in `tuning.giants`: the view, the share of a splash that further pieces take, the rest for a turn passed over.

### Order of work

1. **Side by side:** the simulation; the minibosses and the map; the view and the marks; the room, the bar and the Paviour as data; grey bodies for all six; the checks and the player of scenes in a room.
2. **The Paviour in grey boxes, played by the bots and filmed for the human,** before any body is drawn. The build does not wait for an answer, since all decisions are handed over, so what they may change must be cheap to change: the width of the view is one number, and the rooms are data.
3. **Paviour, Bearer, Tender.** Then **Parade** and **Stevedore.** The **Fettler** last, since it borrows three tools.
4. **The pilot** over the whole run, and healths.

### Held by tests

- **Every turn of every stage of every giant can be walked clear of,** from a grid of places over the whole floor, on the slowest legs, a quarter of a second late, with no dash.
- On red, whoever stands still is not hit, whatever else was left on.
- Never three seconds with nothing to hurt, in any order of breaking.
- Every mark lies where the blow falls.
- The same seed gives the same fight.
- The limits above. Nothing on a giant is as pale as a shot, or has a warning's colour.
- Minibosses take the pilot 25 to 30 seconds, and giants 70 to 110.

## 7. Questions for the playtest

- Is the wider view too small to read?
- Did you know what hit you, each time?
- What did you break first, and would you choose otherwise next time?
- Did you find out by yourself that the lit door is safe, that the red lamp means stand still, that the rail follows you?
- When did you know that the floor was the giant?
- Did you stand in front of the barrel?
- Which of the six would you leave out?
