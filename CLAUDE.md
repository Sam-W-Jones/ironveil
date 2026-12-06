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
- Phase 1: feel prototype. Update this line when a phase is approved as done.
