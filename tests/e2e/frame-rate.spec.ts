import { expect, test } from 'playwright/test';
import { summarise } from '../../src/game/frameStats';
import { graphicsName, isSoftware, onGitHub, report, STRESS_BULLETS, timeFrames } from './frames';
import { start, state } from './game';

/**
 * The frame-rate check from decision 1 in docs/plans/phase-1.md, for a
 * machine with a graphics card. With 2,000 enemy bullets flying, the game
 * must draw at least 59 frames a second on average, with no more than 1% of
 * frames arriving more than 25 ms after the one before.
 *
 * The test browser draws in software unless told otherwise, even on a
 * machine with a graphics card, so this file starts it with the card on.
 * GitHub's machines have none, so it skips itself there. Anywhere else it
 * fails, rather than skips, if the browser still draws in software.
 */
test.use({ launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] } });
test.skip(onGitHub, "GitHub's machines have no graphics card");

const MIN_FPS = 59;
const LATE_MS = 25;
const MAX_LATE_SHARE = 0.01;
/** For the room to fill and the first frames, which set things up, to pass. */
const SETTLE_MS = 2000;
/** Timed without looking in on the game, which could delay a frame. */
const TIMING = { ms: 10_000 };

test('holds 60 frames a second with 2,000 bullets on a graphics card', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  const errors = await start(page, `&stress=${STRESS_BULLETS}`);
  const graphics = await graphicsName(page);
  expect(isSoftware(graphics), `the browser draws in software: ${graphics}`).toBe(false);
  await expect.poll(async () => (await state(page)).bullets.enemy).toBe(STRESS_BULLETS);
  await page.waitForTimeout(SETTLE_MS);

  const run = await timeFrames(page, TIMING);
  const frames = summarise(run);
  const fps = frames.gapMean > 0 ? 1000 / frames.gapMean : 0;
  const late = run.gap.filter((gap) => gap > LATE_MS).length;
  const after = await state(page);
  const numbers = await report(testInfo, 'frame rate with 2,000 bullets', {
    renderer: after.renderer,
    graphics,
    frames: frames.samples,
    fps,
    late,
    latePercent: frames.samples > 0 ? (100 * late) / frames.samples : 0,
    gapP95Ms: frames.gapP95,
    slowestGapMs: Math.max(0, ...run.gap),
    workMeanMs: frames.workMean,
  });

  expect(after.renderer, numbers).toBe('WebGL');
  expect(after.bullets.enemy, numbers).toBe(STRESS_BULLETS);
  expect(fps, numbers).toBeGreaterThanOrEqual(MIN_FPS);
  expect(late, numbers).toBeLessThanOrEqual(MAX_LATE_SHARE * frames.samples);
  expect(errors).toEqual([]);
});
