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
 * The frame rate itself is checked in frame-rate.spec.ts.
 */
const WORK_MEAN_MS = 8;
const WORK_P95_MS = 16.7;
/** For the room to fill and the first frames, which set things up, to pass. */
const SETTLE_MS = 1000;
const MEASURE_MS = 5000;
/** Too few frames to judge by; software drawing on a slow machine can be this slow. */
const MIN_FRAMES = 30;

test("the game's own work stays within budget with 2,000 bullets", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const errors = await start(page, `&stress=${STRESS_BULLETS}`);
  await expect.poll(async () => (await state(page)).bullets.enemy).toBe(STRESS_BULLETS);
  await page.waitForTimeout(SETTLE_MS);

  const frames = summarise(await timeFrames(page, MEASURE_MS));
  const after = await state(page);
  await report(testInfo, 'work with 2,000 bullets', {
    renderer: after.renderer,
    graphics: await graphicsName(page),
    frames: frames.samples,
    workMeanMs: frames.workMean,
    workP95Ms: frames.workP95,
    fps: frames.gapMean > 0 ? 1000 / frames.gapMean : 0,
  });

  expect(after.renderer).toBe('WebGL');
  expect(after.bullets.enemy).toBe(STRESS_BULLETS);
  expect(frames.samples).toBeGreaterThanOrEqual(MIN_FRAMES);
  expect(frames.workMean).toBeLessThan(WORK_MEAN_MS);
  expect(frames.workP95).toBeLessThan(WORK_P95_MS);
  expect(errors).toEqual([]);
});
