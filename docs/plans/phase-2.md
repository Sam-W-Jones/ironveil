# Phase 2 plan: parts

Approved 8 Dec 2026, all yes: decisions 1 to 6 as proposed, with a random part taken by each hit once the pips are gone (decision 3).

**Done when** all tests pass on GitHub, both stress checks still pass (the frame-rate check on this PC), and you play the two preset builds at https://sam-w-jones.github.io/ironveil/ and say they play in clearly different ways. Only you can judge that. At the same time you make the design's open call: keep parts as health, or fall back to a plain health bar. On a yes I mark Phase 2 done in `CLAUDE.md`.

## What you'll play

The same room and Husks, but your mech is now built from parts in six slots: core, legs, left arm, right arm, head and back.

- **Fighting:** the left button fires both arms at once, each with its own weapon. Space or the right button dashes, as now. Q fires the back part's ability.
- **Salvage:** dead Husks sometimes drop a part. Stand on it and press E. The view zooms into a schematic of your mech, where you choose a slot and watch the part go on.
- **Damage:** once your armour pips are gone, each hit knocks one part offline, until the mech has nothing left.
- **Preset builds:** `?build=light` and `?build=heavy` start you in the two builds made to play differently. The debug panel can fit any part to any slot.

## Decisions for you

You can answer in one line, for example "1 yes; 2 yes; 3 random; 4 yes; 5 yes; 6 yes".

1. **Controls.** I propose:
   - the left button fires both arms;
   - Space or the right button dashes, unchanged from Phase 1;
   - Q fires the back ability;
   - E opens the refit screen while you stand on salvage.

   The alternative is one arm on each mouse button, which leaves the dash on Space only. Q and E, like WASD, are read by their position on the keyboard. Yes, or the alternative?

2. **Where part numbers live.** This follows Phase 1's decision 2.
   - **In `src/data/parts.json`:** each part's numbers, editable live in the panel's content section like the patterns:
     - the legs' speed and dash;
     - the arms' fire rate and heat per shot;
     - the core's heat capacity, cooling and armour pips;
     - every part's power, weight and heat.
   - **Removed from `tuning.ts`:** the Phase 1 sliders for those numbers.
   - **Staying in `tuning.ts`:** rules that belong to no one part. These are the dash buffer, invulnerability after a hit, the reset delay, how weight slows you, what offline parts can still do, and the drop chance.
   - **The starting build keeps Phase 1's numbers exactly,** and a test holds it there, so the mech you approved stays the default.

   Yes or no?

3. **Which part a hit takes once the pips are gone.** I propose a random part that is still working, picked by the seeded generator, with the core always last. Once every part is offline, the next hit downs the mech and the room resets. The HUD flashes the slot that was lost. The alternative is a fixed order (back, head, arms, legs, core), which you can plan around but never varies. Random, or fixed order?

4. **Repairs before salvage bays exist.** Salvage bays come with Phase 3's levels. Until then I propose that offline parts stay offline until the room resets. A reset brings back the build you started with: the default, or the `?build=` preset, with every part working. The panel gets a "repair all" button. Yes or no?

5. **Where parts come from.** I propose:
   - each Husk killed has a 30% chance (a slider) to drop a part, picked evenly from all ten by the seeded generator;
   - a part you replace drops where you stand, so you can change your mind;
   - real loot tables wait for Phase 4.

   Yes or no?

6. **The ten parts.** Each changes how you play, not just a number. All are civil, military or prototype; Veil-touched parts wait for Phase 5.

   | Slot | Part             | What it does                                                                                                            |
   | ---- | ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
   | Arm  | Autocannon       | Phase 1's gun: a steady stream. Light and cool.                                                                         |
   | Arm  | Scattergun       | A spread of pellets, slow to fire. Hits hard up close.                                                                  |
   | Arm  | Beam cutter      | Rapid short-range shots that pierce through enemies and fade after about 220 px.                                        |
   | Arm  | Charge lance     | Hold to charge, release to fire one heavy bolt. Damage and heat grow with the charge. Heavy.                            |
   | Core | Fission core     | Phase 1's core: steady power, 3 pips, ordinary heat.                                                                    |
   | Core | Overclocked core | More power for heavy builds and more heat capacity, but 2 pips and a large standing heat load.                          |
   | Legs | Biped legs       | Phase 1's walk and quick dash. Carries a medium load.                                                                   |
   | Legs | Hover legs       | Glides: speeds up and slows down rather than stopping dead. A long gliding dash with a longer cooldown. Carries little. |
   | Head | Scanner          | Shows where each Husk's next volley will go, a moment before it fires.                                                  |
   | Back | Pulse            | Q clears enemy bullets near you, on a cooldown. The panic button.                                                       |

   Left out to keep within ten: quad legs (no dash, a brief shield instead), a second head, and a second back part. Yes, or swaps?

## Things only you can do

- **Now:** answer the decisions above.
- **After each task:** play it and tell me what to change, in numbers where you can. The panel's Copy button gives me your slider and part changes.
- **At the end:** play `?build=light` and `?build=heavy` for a few minutes each, and say whether they play in clearly different ways. Then keep parts as health or switch to a health bar.

## Defaults I'll take

I'll log these in `docs/decisions.md`. Tell me if you object to any. Where a choice is about feel, it is a slider or a part number in the panel.

**Builds and budgets**

- **The starting build** is the fission core, biped legs and the autocannon in the left arm, with the other slots empty. Your one gun moves from the middle of the mech to its left arm. An empty arm fires nothing.
- **The presets live in `src/data/builds.json`:**
  - `light`: hover legs, fission core, beam cutter and autocannon, pulse;
  - `heavy`: overclocked core, biped legs, charge lance and scattergun, scanner, pulse.
- **Power** is a hard limit. Cores supply it and every other part draws on it. The refit screen will not fit a part that leaves the power below zero, and says why.
- **Weight** slows you once it passes what your legs carry. Each unit over takes a share off walking speed and dash distance, down to a floor. Both values are sliders. A build within the legs' limit moves at their full speed.
- **Heat:**
  - both arms share the core's heat. An overheat locks both arms, and never movement;
  - each part's heat is a standing load, so the heat bar never cools below the total, and a hot build has less room to fire;
  - the heat bar marks that floor.
- **Aim:** each arm's shots head for the aim point, so close targets are still hit.

**Damage and salvage**

- **The mech takes more hits than in Phase 1.** The starting build's three pips go first, then its three parts, so it goes down on the seventh hit, not the fourth. Pips are a number on each core, so you can tune this.
- **An offline part keeps a weak basic function,** as the design asks. Each of these is a slider:
  - an offline arm fires a weak single shot;
  - offline legs walk at 60% speed and dash with twice the cooldown;
  - an offline core holds half its heat capacity;
  - an offline head or back does nothing.
- **The HUD** gains a row of six slot marks by the pips: lit if working, dark if offline, an outline if empty. It also gains a bar for the back ability's cooldown. The HUD still shows no text.
- **Salvage** lies on the floor until the room resets, drawn in a colour none of the reserved colours use. It shows the shape of its slot.

**The refit screen** (your request of 7 Dec)

- **The game pauses while it is open.** The camera zooms in on your mech, and a large schematic of it is drawn in code over the room, like a technical display:
  - its six slots, each with a line to where its part attaches;
  - what each slot holds now;
  - bars for power, weight and heat.
- **Choosing a slot:** click it, or press 1 to 6. The bars show the change that fit would make before you confirm.
- **Fitting:** the new part slides onto its attachment point, the old one comes away and drops to the floor, and the bars move to their new values. Then the camera zooms back out to play. Esc leaves without fitting, and the salvage stays where it was.
- **Text:** the screen shows part names, numbers and one plain line on what each part does. It uses the browser's monospace font, so no font files. No lore or story text until Phase 5.
- **Replays still work.** Your refit choices are inputs to the simulation, like keys, so the same seed and inputs still give the same run.

**On the field**

- **Builds look different:** each part is drawn in code as a simple shape, from a few numbers in its data. Offline parts are drawn dark.
- **Sound:** placeholder sounds for the new weapons, the pulse, a part going offline and a part being fitted, through the same limit as Phase 1's sounds.

**Technical:** the parts schema follows the handover's `PartDef`, with these changes:

- arms add a fire rate and an optional charge;
- legs add walking speed, how much they carry and how they move;
- cores add pips and cooling;
- the head and back name a behaviour, with its numbers.

Patterns gain an optional range and piercing. The `veil` tier is refused until Phase 5, as phantom bullets were in Phase 1.

## Tasks

I'll do one task at a time. Each ends with a playtest note, tests and lint pass before every commit, and I push after each task.

1. **Parts data and the build.**
   - `parts.json`, `builds.json` and their schemas.
   - The mech's speed, dash, gun and heat come from its parts.
   - `?build=`, and the panel's part picker per slot, repair-all button and part numbers.
   - A test holds the starting build to Phase 1's numbers.
2. **Two arms.** Both fire from the left button through the one pattern runner, each at its own rate, from its own muzzle, on shared heat. The mech is drawn from its parts.
3. **Budgets.** The power limit, weight against the legs' carry, and heat loads, with the floor on the heat bar.
4. **The weapons.** The scattergun (data only), the beam cutter (range and piercing, hitting each enemy once per bullet) and the charge lance (charge on hold, fire on release).
5. **Cores and legs.** The overclocked core, and the hover legs' gliding walk and dash.
6. **Head and back.**
   - The scanner's early warning, in a colour of its own.
   - The pulse on Q, with its cooldown bar.
7. **Parts as health.**
   - Once the pips are gone, hits take parts offline, as decision 3 says.
   - Offline parts keep their weak functions, and the mech goes down when every part is offline.
   - The HUD's slot marks.
8. **Salvage.** Husks drop parts, salvage lies on the floor, E on it opens the refit screen, and replaced parts drop.
9. **The refit screen.** The zoom, the schematic, the budget bars with their preview, fitting and leaving.
10. **Readability and sound pass.** Colours for salvage, the scanner's warning and the pulse, all checked against the reserved colours as in Phase 1, plus the new sounds.
11. **Browser tests and the presets.**
    - The refit flow from drop to fitted part.
    - The `?build=` presets.
    - The HUD's slot marks.
    - Each weapon firing.
    - The smoke test plays a two-arm build.
    - Both stress checks run again, and I give you the frame-rate numbers.

Unit tests arrive with the task that needs them:

- every part refers to a pattern that exists, and the starting build matches Phase 1 (task 1);
- heat shared between arms (task 2);
- the power limit, weight against carry, and heat loads (task 3);
- pellet counts and angles, piercing hits each enemy once, range ends a bullet, and charge sets damage and heat (task 4);
- gliding speeds up and slows down as set (task 5);
- the pulse clears only bullets in range, and the scanner's timing (task 6);
- pips first, then a part, core last, offline functions, and going down (task 7);
- drops and refits replay the same from the same seed and inputs (tasks 8 and 9).

## Not in Phase 2

- More rooms, doors, salvage bays or level generation (Phase 3).
- Loot tables, tier odds and new enemy types (Phase 4).
- Veil-touched parts, lore in part descriptions, the codex and saves (Phase 5).
- An inventory or stash: a part you leave on the floor is gone when the room resets.
- Quad legs and a second head or back part.
- Controller support and menus (Phase 6).

## Risks

- **The Phase 1 feel could drift.** Moving the numbers into parts and the gun onto an arm touches everything you approved. The starting-build test and a quick play after task 2 guard it.
- **Parts as health may feel harsh in one room of endless Husks.** That is what the end-of-phase call is for, and the health bar is the design's fallback.
- **The refit screen is the first real interface with text.** Its look may take a round of your feedback.
- **Piercing bullets and two arms add work per step.** The stress checks run again in task 11.
- **Files grow.** `GameScene.ts` is at 263 lines, so part drawing, the refit screen and salvage each get their own module.
