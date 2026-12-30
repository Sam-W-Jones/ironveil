import { expect, test, type Page } from 'playwright/test';
import { state, tuning, waitSteps } from './game';
import { beginRun, choose, openTitle, setting, untilMenu } from './menus';

/** The menus over the real game (plan, Phase 6), worked by mouse and by keys. */

const seedInAddress = (page: Page): string | null => new URL(page.url()).searchParams.get('seed');

test('opens on the title, with nothing begun, and starts a run from it', async ({ page }) => {
  const errors = await openTitle(page);
  await expect(page.getByRole('heading', { name: 'IRONVEIL' })).toBeVisible();
  expect((await state(page)).picture.showing).toBe('title');
  expect((await state(page)).tick).toBe(0);
  expect(seedInAddress(page)).toBeNull();
  // Nothing to continue, on a first visit.
  await expect(page.getByRole('button', { name: /^Continue/ })).toHaveCount(0);

  await choose(page, 'New run');
  // The two others say what opens them, and do nothing.
  const closed = page.getByRole('button', { name: /^Breaker/ });
  await expect(closed).toHaveAttribute('aria-disabled', 'true');
  await closed.click({ force: true });
  await untilMenu(page, 'new');
  await choose(page, 'Standard');
  await untilMenu(page, null);
  const { run, tick, picture } = await waitSteps(page, 10);
  expect(tick).toBeGreaterThan(0);
  expect(picture.showing).toBe('fight');
  expect(seedInAddress(page)).toBe(String(run!.seed));
  expect(errors).toEqual([]);
});

test('takes a typed seed, and refuses what is not one', async ({ page }) => {
  await openTitle(page);
  await choose(page, 'New run');
  await page.getByLabel('Seed').fill('12x');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('whole number');
  await untilMenu(page, 'new');
  await page.getByLabel('Seed').fill('1234');
  await page.keyboard.press('Enter');
  await untilMenu(page, null);
  expect((await state(page)).run!.seed).toBe(1234);
});

test('pauses, works by keys alone, and goes on from the same step', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  const { tick } = await state(page);
  await page.waitForTimeout(400);
  expect((await state(page)).tick).toBe(tick);
  // One entry has the focus, and it shows.
  await expect(page.getByRole('button', { name: /^Resume/ })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
  await page.keyboard.press('Enter');
  await untilMenu(page, 'settings');
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  // Back where it was opened from.
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeHidden();
  await untilMenu(page, 'pause');
  await page.keyboard.press('Escape');
  await untilMenu(page, null);
  await waitSteps(page, 5);
});

test('ends a run on the second press, and shows what it came to', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  await page.keyboard.press('Escape');
  await choose(page, 'End the run');
  await untilMenu(page, 'pause');
  await choose(page, 'Press again');
  const summary = page.getByRole('dialog', { name: 'The end of the run' });
  await expect(summary).toContainText('RUN ENDED');
  await choose(page, 'Title');
  await untilMenu(page, 'title');
  // It counts as a run, and there is none left to continue.
  await expect(page.locator('#menus')).toContainText('1 run, 0 complete');
  await expect(page.getByRole('button', { name: /^Continue/ })).toHaveCount(0);
});

test('leaves a run for the title, and continues it', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  const { seed } = (await waitSteps(page, 30)).run!;
  await page.keyboard.press('Escape');
  await choose(page, 'Leave to the title');
  await untilMenu(page, 'title');
  await choose(page, 'Continue');
  await untilMenu(page, null);
  expect((await waitSteps(page, 5)).run!.seed).toBe(seed);
  // The next visit offers it too.
  await openTitle(page);
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('Upper Yards');
});

test('keeps the settings, and works them into the game', async ({ page }) => {
  await openTitle(page, '?debug=1');
  const shown = (name: string) => page.getByLabel(name, { exact: true });
  await expect(shown('camera.shake')).toHaveValue(String(tuning.camera.shake));
  await choose(page, 'Settings');
  await setting(page, 'Screen shake').click();
  await setting(page, 'Colours').click();
  await setting(page, 'Speed of enemy bullets').click();
  await setting(page, 'Faint phantoms').click();
  await setting(page, 'Volume').press('ArrowLeft');
  // A key of your own for the dash.
  await setting(page, 'Dash').click();
  await page.keyboard.press('KeyF');
  await expect(setting(page, 'Dash')).toContainText('F');

  await openTitle(page, '?debug=1');
  await expect(shown('camera.shake')).toHaveValue('0');
  await expect(shown('phantoms.plain')).toHaveValue('1');
  await expect(shown('enemies.bulletSpeed')).toHaveValue('0.85');
  await expect(shown('bullets.enemyColor')).not.toHaveValue(tuning.bullets.enemyColor);
  await expect(shown('sound.volume')).toHaveValue(String(tuning.sound.volume * 0.9));
  await beginRun(page);
  const dashes = () => page.evaluate(() => window.ironveil!.state()!.player.dashing);
  expect(await dashes()).toBe(false);
  await page.keyboard.down('KeyD');
  await page.keyboard.press('KeyF');
  await expect.poll(dashes).toBe(true);
});

test('starts with less moving where the system asks for that', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTitle(page);
  await choose(page, 'Settings');
  await expect(setting(page, 'Screen shake')).toHaveAttribute('aria-checked', 'false');
  await expect(setting(page, 'Flashes')).toHaveAttribute('aria-checked', 'false');
});
