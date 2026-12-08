# Phase 1 plan: feel prototype

Approved 6 Dec 2026, all yes: decisions 1, 2 and 3 as proposed, with this PC counting for the frame-rate check. `prngs.md` was moved out of the repo.

Done 8 Dec 2026: all tests passed on GitHub (a58c1a5), the frame-rate check passed on the RTX 3060 at 60 frames a second with no late frames, and the human played five minutes on the live site and said go.

**Done when** all tests pass on GitHub, the frame-rate check passes on a real graphics card (decision 1; it skips itself on GitHub, and a skip does not count), and you play five minutes at https://sam-w-jones.github.io/ironveil/ and say that moving, dashing, dodging and shooting are fun. This is a go or no-go gate, and only you can pass it. On a no-go we stay in Phase 1 and tune or rework from your notes. On a go I mark Phase 1 done in `CLAUDE.md`.

## Decisions for you

You can answer in one line, for example "1 yes, this PC is enough; 2 yes; 3 yes; delete prngs.md".

1. **How the stress test measures speed.** The handover's test (fail if the average frame time exceeds 16.7 ms) can't pass as written, for two reasons:
   - The test browser draws at most 60 frames a second, so frames are 16.67 ms apart at best. One late frame in 300 lifts the average above 16.7 ms.
   - CI has no graphics card, so it almost certainly draws in software. Drawing in software on this PC, 2,000 bullets ran at 18 to 30 frames a second, even though Phaser's own work took about 1 ms a frame.

   I propose two checks, both with 2,000 bullets kept alive:
   - **The CI check, on every push:** the game's own work takes under 8 ms a frame on average, and under 16.7 ms in 95% of frames. This times only the game's code, not the graphics card's drawing, so CI's slow software graphics can't fail it. It catches code that gets slow.
   - **The frame-rate check, on this PC:** the test browser is started with the graphics card switched on (by default it draws in software even here). It needs at least 59 frames a second on average, with no more than 1% of frames arriving more than 25 ms after the one before. It skips itself on GitHub. Anywhere else it fails, rather than skips, if the browser is still drawing in software. I run it before the go or no-go and give you the numbers.

   Both checks fail unless the game is drawing with WebGL, and they save the renderer name and their numbers with the test report.

   The design asks for 60 frames a second on a mid-range laptop, but I can only test this desktop (RTX 3060). I recommend counting this PC as enough. If a laptop is handy, open the live site with `?stress=2000` on it and tell me the frame rate the debug panel shows: 59 or more passes.

2. **Where pattern, enemy and room numbers live.** The rules say every tunable number lives in `tuning.ts`, but also that bullet patterns and enemies are data files in `src/data`. I propose:
   - Pattern, Husk and room numbers stay in the data files: bullet speed, count and size; Husk health, speed and range; the room's size, walls and cover blocks. The room file is a small shape of my own, because the handover leaves room data for later.
   - The debug panel gets a second section that edits these live, with a button that copies your changes so they can go back into the files. Changing a room number rebuilds the room.
   - Everything else lives in `tuning.ts`: movement, dash, fire rate, heat, armour, camera, enemy count and sound.

   Yes or no?

3. **Build the debug panel second, not 11th.** The handover lists it 11th, but rule 7 says every number shows in the panel. Built second, it lets you tune every later task with sliders while you playtest. Its bullet count, invulnerability toggle and spawn button arrive with the tasks that need them. Yes or no?

## Things only you can do

- **Now:** delete `prngs.md` from the repo folder, or tell me to. One of my review agents left it there. Until it's gone, lint fails on this PC and I can't commit.
- **After each task:** play it and tell me what to change, in numbers where you can ("the dash cooldown feels long at 900 ms"). Slider changes last until you reload, so press Copy in the panel and paste the result to me, and I'll put the values in the files.
- **At the end:** play five minutes on the live site and say go or no-go. Optionally, do the laptop check in decision 1.

## What you'll play

One dark room with cover blocks. WASD or the arrow keys move, the mouse aims, the left button fires and Space or the right button dashes. Husks come at you three at a time. The HUD shows your armour pips, heat and whether the dash is ready. The key left of 1 (`` ` ``) opens the debug panel.

## Defaults I'll take

I'll log these in `docs/decisions.md`. Tell me if you object to any. Where a choice is about feel, it is a slider or toggle in the debug panel, so you can change it while playing.

**Feel**

- **The room** is 1280 × 720, a bit bigger than the 960 × 540 screen, so the camera follows you and leans toward your aim.
- **Walls and cover stop bullets** from both sides.
- **Dash:** in your movement direction, or toward your aim if you are standing still. Walls stop it, you can fire during it, and the cooldown counts from its start. A quick tap is never lost.
- **Firing:** 8 shots a second. The simulation runs 60 steps a second, so the gaps between shots alternate between 117 and 133 ms.
- **Heat** drains to zero during the 1.5 s overheat lockout.
- **Armour:** while you are invulnerable, bullets pass through you. Touching a Husk counts as a hit. At zero pips the room resets after a short pause, with no text. Your slider changes survive the reset, but not a reload.
- **Husks:** three at a time. Your design says one Husk; I read that as one enemy type. The count is a slider, so set it to 1 if you meant a duel. Each Husk killed is replaced after a delay at a seeded spot away from you, and flashes before it acts. Starting numbers:
  - health 10 (about 1.25 s of your fire);
  - speed 90 px/s, and it stops at about 240 px from you;
  - bursts of 3 shots at 220 px/s, and rings of 12 at 120 px/s.
- **Colours:** enemy bullets hot pink, your bullets cyan, your hitbox a white dot. Nothing else uses those colours.
- **Aim** keeps tracking when the cursor leaves the game area.
- **Sound** starts on your first key press or click, because browsers block it until then. Volume and mute are in the debug panel.
- **The game pauses** while its window is in the background.

**Technical**

- **Zod 4.6.7, pinned exactly.** It is on the handover's approved list.
- **The debug panel** is an HTML column on the right of the page. `` ` `` toggles it and `?debug=1` opens it at load. It ships in the public build, as the handover makes debug tools part of the product, and it replaces the Phase 0 seed and frame-rate readout.
- **Pushing after each task** carries on as approved in Phase 0. Every push updates the public site.

Smaller technical choices go straight into `docs/decisions.md`: JSON content checked by Zod at load (with `damage` and `preferredRange` added, and `phantom` bullets rejected until Phase 5), blending between steps on fast screens, a pool of 4,096 bullets drawn with a baked glow and no Phaser lights or filters, the RNG as a class, lint limits on `src/sim`, a separate HUD scene, the test hook, and unit tests outside `src/sim`.

## Tasks

I'll do one task at a time. Each ends with a playtest note: how to run it, what to try and which values to tune. Tests and lint pass before every commit, and I push after each task.

1. **World and room.**
   - Install Zod, and load the room, patterns and Husk from JSON.
   - Turn the RNG into a class.
   - Write the fixed-step world loop, blending between steps when drawing.
   - Draw the room in code: floor, walls and cover. A game scene replaces the boot scene.
2. **Debug panel.** If decision 3 is no, this comes after task 9, as the handover orders, and the controls that tasks 5, 7 and 8 add come with it.
   - Sliders for every value in `tuning.ts`, plus the content section if decision 2 is yes.
   - The seed, frame rate, renderer and frame times, and a button that copies changed values.
3. **Movement and camera.** Eight-direction movement with instant response, aim toward the mouse, the camera lean, and sliding along walls.
4. **Dash and hitbox.**
   - The dash, with invulnerability and a cooldown. The HUD shows when it is ready.
   - The hitbox: a bright dot drawn above everything.
5. **Bullets.**
   - Typed arrays, the spatial grid, the image pool with the baked glow, and removal at the arena edge, walls and cover.
   - `?stress=N` keeps N enemy bullets flying around the room, with you invulnerable, so you can see bullets before anything shoots. The panel shows the live bullet count.
6. **Patterns, autocannon and heat.**
   - The pattern runner reads `PatternDef` data for every shooter.
   - The autocannon fires while the left button is held.
   - Heat builds with each shot and cools after a pause. Overheating locks the weapon, never movement.
   - The HUD gets a heat bar.
7. **Armour.**
   - Three pips on the HUD. A hit removes one and gives 1 s of invulnerability. At zero the room resets.
   - Adds the invulnerability toggle to the panel. Until the Husk exists, open `?stress=30` and switch invulnerability off to test it.
8. **The Husk.**
   - It chases to mid range, then alternates an aimed three-shot burst and a slow twelve-bullet ring.
   - Your bullets damage it.
   - Adds the spawn-enemy button.
9. **Readability pass.** The reserved colours, the glow's size and strength, the draw order (floor, cover, mechs, your bullets, enemy bullets, hitbox), hit flashes and the spawn warning.
10. **Placeholder sound.** A looping low drone and synthesised shot and hit sounds through the Web Audio API, with a limit so rapid fire never piles up.
11. **Browser tests.**
    - The stress test, with the two checks from decision 1.
    - A longer smoke test that moves, aims, fires and dashes for three seconds, and fails if the game is not drawing with WebGL.
    - CI runs the smoke test and the CI check on every push. The frame-rate check runs only on this PC; I run it and put the numbers in the task note.

The handover's required unit tests arrive with the task that needs them:

- the same seed and inputs give the same world after 600 steps (task 1, extended as each system lands);
- the dash's invulnerability window (task 4);
- the grid finds every hit brute force finds (task 5);
- pattern counts and angles, heat build and cooling, and the overheat lockout (task 6);
- armour loss (task 7).

## Not in Phase 1

Everything on the handover's "Not yet" list stays out. Also out:

- Husks dropping weapons;
- lighting and screen filters (Phase 5);
- pathfinding;
- a game-over screen, or any in-game text outside the debug panel;
- saving slider values between visits.

## Risks

- **Husks can snag on cover.** They steer straight at you with no pathfinding. That is fine for one room, but watch for it.
- **Only Chromium on this PC is tested.** Firefox, Safari and laptops are unchecked, so your friends' machines will tell us more.
