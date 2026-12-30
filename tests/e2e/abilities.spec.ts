import { expect, test } from 'playwright/test';
import {
  freeze,
  hudColour,
  near,
  quietRoom,
  rgb,
  start,
  state,
  thickBars,
  tuning,
  unfreeze,
} from './game';

test('Q fires the pulse once a back part is fitted, and its bar recharges', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await thickBars(page);
  // Without a back part, Q does nothing and there is no bar.
  await page.keyboard.press('KeyQ');
  expect((await state(page)).pulse).toBeNull();

  await page.getByLabel('build.back').selectOption('pulse');
  await expect.poll(async () => (await state(page)).pulse?.charge).toBe(1);
  await freeze(page);
  expect(near(await hudColour(page, 'ABILITY', 0.5), rgb(tuning.pulse.color))).toBe(true);
  await unfreeze(page);

  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await state(page)).pulse?.fired).toBe(1);
  const after = (await state(page)).pulse!;
  // The cooldown is 8 s: the bar has only just begun to fill.
  expect(after.charge).toBeLessThan(0.1);
  await freeze(page);
  expect(near(await hudColour(page, 'ABILITY', 0.5), rgb(tuning.hud.trackColor))).toBe(true);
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
