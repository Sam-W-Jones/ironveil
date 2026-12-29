# Phase 2b plan: the 3D look

Approved 29 Dec 2026 under the standing approval in [roadmap.md](roadmap.md). It sits between Phases 2 and 3, so the numbers used by the earlier plans keep their meaning.

**Done when** the game plays as it did at the end of Phase 2, drawn in 3D; the refit screen is the bay from the reference page, driven by the simulation; every test passes on GitHub; and the CI work check still passes with 2,000 bullets.

## The rule that matters most

The fight's simulation does not change, so nothing about dodging changes. (The refit's rules do, to suit the bay: see task 6.) Bullets stay flat dots of the same size, colour and place, drawn above everything but the hitbox. A 3D mech is a costume on the same circle.

## How it fits together

- **Two canvases, one on the other.** Below, three.js draws the room, the mechs, the salvage and the effects. Above, on a see-through canvas, Phaser draws the bullets, the hitbox and the HUD, as now.
- **They line up exactly.** The 3D camera is orthographic and tilted, and the room is stretched along y by exactly what the tilt squashes. So a point on the bullets' plane lands on the same pixel in both canvases. `src/stage/space.ts` holds this and nothing else, and its tests hold it to a hundredth of a pixel.
- **The bullets' plane is chest height.** The floor lies below it. Cover blocks rise to it, so a block's top face is exactly the rectangle bullets stop at, and its front face is the only part that hangs below.
- **Mechs are drawn larger than their old squares,** about 62 px tall, because the reference's detail needs room. The hitbox and the body circle keep their sizes.
- **Quality levels.** `high` has sharp shadows, bloom and smooth edges, and `medium` cheaper ones. `low` has no shadows, bloom or smoothing, and draws at half resolution. The game starts on a guess from the graphics driver, steps down if frames run late, and `?quality=` fixes it.

## Modules

- `src/models`: the model kit from the reference page (chamfered hulls, panel lines, bolts, hoses, baked shading), the materials, and every part and enemy model. Loads three.js, never Phaser.
- `src/stage`: the combat picture. The renderer, the camera, the room, the mechs, the salvage and the effects. It reads the world and never changes it.
- `src/bay`: the refit bay. HTML for the words and bars, three.js for the mech on its turntable and the close-up beside the panel.
- `src/game`: Phaser, as before, less the views that move to `src/stage`.

## Tasks

1. **Foundation.** `three`, its types and the fonts; the stage's renderer, camera and quality levels; the see-through Phaser canvas; `space.ts` with its tests.
2. **The model kit** ported to strict TypeScript, with the three reference frames and eighteen reference parts.
3. **Game models.** Each of the ten parts and the Husk gets a model, named in its data, and any legs carry any core.
4. **The room, the mechs and the Husks** on the stage: walking, aiming, recoil, the offline look, hit flashes, warm-up.
5. **Effects and floor marks:** muzzle flashes, sparks, bursts, spawn warnings, the dash's flames and salvage. The scanner's lines and the pulse's ring stay in Phaser, since they must line up with bullets.
6. **The refit bay,** laid out as the reference page: slots on the left, the mech in the middle, the part on the right, totals along the foot. You browse the parts on the floor from inside it, and it stays open until you leave.
7. **The HUD** in the bay's type and colours, still in Phaser.
8. **Tests and speed.** The browser tests that read pixels of the old squares read the stage's own report instead, and the work check covers both canvases.

## Risks

- **Two canvases cost more than one.** Laptops without a graphics card may need `low`. The quality guess and the step-down exist for that.
- **A tilted mech hides floor behind it.** Bullets are drawn above it, so they are never the thing hidden.
- **The reserved colours** meet a new, bright orange. Orange never appears on a bullet, and the readability test gains the new palette.
