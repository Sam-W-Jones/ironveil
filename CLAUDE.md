# Project: mecha bullet hell roguelike (working title TBD)

Browser game. TypeScript (strict), Phaser 4, Vite.
Read docs/handover.md and docs/design.md before large changes.

## Commands
- npm run dev       start the dev server
- npm run test      unit tests (Vitest)
- npm run test:e2e  browser smoke and stress tests (Playwright)
- npm run lint      ESLint and Prettier check
- npm run build     production build

## Rules
- src/sim is plain TypeScript: no Phaser imports, no Math.random, no Date.now.
- The simulation runs on a fixed 1/60 s step with the seeded RNG in src/sim/rng.ts.
- Bullets live in typed arrays in src/sim/bullets.ts. Do not use Phaser physics for them.
- Content is data in src/data, validated with Zod. New content should not need new code.
- Every tunable number lives in src/config/tuning.ts and shows in the debug panel.
- three.js draws the room, mechs, salvage and effects (src/stage, src/models) and the
  refit bay (src/bay). Phaser draws bullets, the hitbox and the HUD over it (src/game).
- src/stage/space.ts is the only place that maps the simulation to 3D.
- Use Phaser 4 APIs only. Check the Phaser 4 docs and its skills/ folder when unsure.
- Use the skills in node_modules/phaser/skills: they match the pinned Phaser version.
- Ask before adding a dependency.

## Workflow
- Each phase starts with a plan in docs/plans/. Wait for approval before building.
- One task at a time. Tests and lint pass before every commit.
- Log unplanned choices in docs/decisions.md.
- End each task with: how to run it, what to playtest, which tuning values matter.
- The human judges feel. Do not claim something feels good.

## Story guardrail
- In-game text may hint at the two hidden truths described in docs/handover.md,
  but must never state either. (The handover and design docs are local only.)

## Current phase
- Phase 13, the turn (docs/plans/phase-13.md), and Phase 14, three acts and giants
  (docs/plans/phase-14.md), are being built. docs/plans/roadmap-2.md has the order. Update
  this line when a phase starts.
- Phases 7 to 10 (fights you can read, choices, places, reasons to return) were finished on
  30 Dec 2026, and Phase 11, arrivals, and Phase 12, strange machines, on 31 Dec 2026. All
  wait for a playtest. Phases 11 and 12 are joined on wip/p12-join, and so is
  wip/p11-fall (the launch's fall, the first landing and larger words).
- Phase 2b, the 3D look, and Phase 3, a run, were finished on 29 Dec 2026. Phase 4, loot
  and enemies, Phase 5, the veil, the codex and saves, and Phase 6, menus, settings, a
  controller and music, were finished on 30 Dec 2026. All wait for a playtest.
- Phase 2 was approved as done on 29 Dec 2026, with parts as health kept.
- From 29 Dec 2026 the human has handed over all decisions for a long unattended
  build: see docs/plans/roadmap.md. Until they are back, plans need no approval,
  and main moves only when a phase is finished and CI passes on the branch.
