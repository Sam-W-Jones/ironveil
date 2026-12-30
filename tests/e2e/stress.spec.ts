import { expect, test } from 'playwright/test';
import { summarise } from '../../src/game/frameStats';
import { graphicsName, report, STRESS_BULLETS, timeFrames } from './frames';
import { start, state } from './game';

/**
 * The CI check from decision 1 in docs/plans/phase-1.md, run on every push.
 * With 2,000 enemy bullets flying, the game's own work, updating and drawing,
 * must average under 8 ms a frame and stay under 16.7 ms in 95% of frames.
 * It times only the game's code, not the graphics card, so a machine drawing
 * in software, as GitHub's does, cannot fail it; it catches code that gets slow.
 * The game's first few hundred frames also build shapes ahead of their use, for
 * a set time in each (`stage.buildMs`). That lasts seconds at 60 fps, but
 * minutes on a machine this slow, so it hurries that along and waits for its end.
 * The frame rate itself is checked in frame-rate.spec.ts.
 */
const WORK_MEAN_MS = 8;
const WORK_P95_MS = 16.7;
/** The most the debug panel lets building take of a frame, in milliseconds. */
const HURRIED_BUILD_MS = '20';
/** For the room to fill and the first frames, which set things up, to pass. */
const SETTLE_MS = 1000;
/**
 * It times at least 5 s, and on until 60 frames, up to 30 s in all, as
 * GitHub's software drawing gives under 5 frames a second.
 */
const TIMING = { ms: 5000, minFrames: 60, maxMs: 30_000 };
/** Fewer than this is too few to judge by, even for a machine that slow. */
const MIN_FRAMES = 20;

test("the game's own work stays within budget with 2,000 bullets", async ({ page }, testInfo) => {
  const errors = await start(page, `&stress=${STRESS_BULLETS}&debug=1`);
  await page.getByLabel('stage.buildMs').fill(HURRIED_BUILD_MS);
  await expect.poll(async () => (await state(page)).picture.fight.preparing).toBe(false);
  // The panel takes time of its own, and is closed in play.
  await page.keyboard.press('Backquote');
  await expect(page.getByLabel('stage.buildMs')).toBeHidden();
  await expect.poll(async () => (await state(page)).bullets.enemy).toBe(STRESS_BULLETS);
  await page.waitForTimeout(SETTLE_MS);

  const frames = summarise(await timeFrames(page, TIMING));
  const after = await state(page);
  const numbers = await report(testInfo, 'work with 2,000 bullets', {
    renderer: after.renderer,
    graphics: await graphicsName(page),
    frames: frames.samples,
    workMeanMs: frames.workMean,
    workP95Ms: frames.workP95,
    fps: frames.gapMean > 0 ? 1000 / frames.gapMean : 0,
  });

  expect(after.renderer, numbers).toBe('WebGL');
  expect(after.bullets.enemy, numbers).toBe(STRESS_BULLETS);
  expect(frames.samples, numbers).toBeGreaterThanOrEqual(MIN_FRAMES);
  expect(frames.workMean, numbers).toBeLessThan(WORK_MEAN_MS);
  expect(frames.workP95, numbers).toBeLessThan(WORK_P95_MS);
  expect(errors).toEqual([]);
});
