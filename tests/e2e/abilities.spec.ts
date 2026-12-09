import { expect, test, type Page } from 'playwright/test';
import {
  colourAt,
  freeze,
  near,
  quietRoom,
  rgb,
  start,
  state,
  tuning,
  unfreeze,
  viewToPage,
} from './game';

/** The colour in the middle of the pulse's bar, right of the dash bar. */
async function pulseBarColour(page: Page): Promise<number[]> {
  const { margin, dashWidth, barGap, pulseWidth, dashHeight } = tuning.hud;
  const x = margin + dashWidth + barGap + pulseWidth / 2;
  const y = tuning.view.height - margin - dashHeight / 2;
  return colourAt(page, await viewToPage(page, x, y));
}

test('Q fires the pulse once a back part is fitted, and its bar recharges', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  // Without a back part, Q does nothing and there is no bar.
  await page.keyboard.press('KeyQ');
  expect((await state(page)).pulse).toBeNull();

  await page.getByLabel('build.back').selectOption('pulse');
  await expect.poll(async () => (await state(page)).pulse?.charge).toBe(1);
  await freeze(page);
  expect(near(await pulseBarColour(page), rgb(tuning.pulse.color))).toBe(true);
  await unfreeze(page);

  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await state(page)).pulse?.fired).toBe(1);
  const after = (await state(page)).pulse!;
  // The cooldown is 8 s: the bar has only just begun to fill.
  expect(after.charge).toBeLessThan(0.1);
  await freeze(page);
  expect(near(await pulseBarColour(page), rgb(tuning.hud.trackColor))).toBe(true);
  await unfreeze(page);

  // Pressed again while it recharges, it does nothing.
  await page.keyboard.press('KeyQ');
  expect((await state(page)).pulse?.fired).toBe(1);
  expect(errors).toEqual([]);
});

test('the scanner warns of each Husk volley before it fires', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  expect((await state(page)).warnings).toBeNull();
  await page.getByLabel('build.head').selectOption('scanner');
  await expect.poll(async () => (await state(page)).warnings).not.toBeNull();
  // The room's Husks arrive, warm up and fire within a few seconds.
  await expect
    .poll(async () => (await state(page)).warnings?.length ?? 0, { timeout: 15_000 })
    .toBeGreaterThan(0);
  const { warnings, mech } = await state(page);
  // 450 ms is 27 steps.
  expect(mech.scanner).toEqual({ warnMs: 450 });
  for (const warning of warnings!) {
    expect(warning.steps).toBeGreaterThanOrEqual(1);
    expect(warning.steps).toBeLessThanOrEqual(27);
    expect(warning.headings.length).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});
