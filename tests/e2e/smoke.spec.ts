import { expect, test } from 'playwright/test';

// Handover Phase 0: load the page, wait two seconds, fail on any console
// error, and save a screenshot.
const BOOT_WAIT_MS = 2000;
const SEED = 12345;

test('the game boots without console errors', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));

  await page.goto(`./?seed=${SEED}`);
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForTimeout(BOOT_WAIT_MS);

  const screenshot = testInfo.outputPath('smoke.png');
  await page.screenshot({ path: screenshot });
  await testInfo.attach('screenshot', { path: screenshot, contentType: 'image/png' });

  expect(errors).toEqual([]);
  expect(new URL(page.url()).searchParams.get('seed')).toBe(String(SEED));
});
