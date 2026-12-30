import { expect, test, type Page } from 'playwright/test';
import { open, state, waitSteps } from './game';
import { beginRun, choose, openTitle, setting, untilMenu } from './menus';
import { runState } from './run';

/** What one visit to the page leaves for the next, and one tab for another (plan, Phase 6). */

const button = (page: Page, name: RegExp) => page.getByRole('button', { name });

/** Begins a run and lets it be saved. Returns its seed. */
async function leaveARun(page: Page): Promise<number> {
  await openTitle(page);
  await beginRun(page);
  await waitSteps(page, 20);
  return (await runState(page)).seed;
}

test('a run from a link says it is not kept, and leaves the one you had', async ({ page }) => {
  const own = await leaveARun(page);
  await page.keyboard.press('Escape');
  await expect(button(page, /^Leave to the title/)).toContainText('The run is kept');

  const linked = own === 9 ? 8 : 9;
  const errors = await open(page, `seed=${linked}`);
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  // It no longer says the run is kept: it says that it is not.
  await expect(button(page, /^Leave to the title/)).not.toContainText('The run is kept');
  await expect(button(page, /^Leave to the title/)).toContainText('This run is not kept');
  await choose(page, 'End the run');
  await choose(page, 'Press again');
  // A new run from here would take the place of yours, so it asks as the title does.
  await choose(page, 'New run');
  await untilMenu(page, 'new');
  await expect(page.locator('#menus')).toContainText('takes the place of the run in progress');
  await page.keyboard.press('Escape');
  await untilMenu(page, 'title');
  await choose(page, 'Continue');
  await untilMenu(page, null);
  expect((await runState(page)).seed).toBe(own);
  expect(errors).toEqual([]);
});

test('an address kept from a run of your own opens on the title', async ({ page, context }) => {
  const own = await leaveARun(page);
  // A new tab has the address, as from a bookmark, but not what the page noted in its history.
  const later = await context.newPage();
  await later.goto(`./?seed=${own}&scenes=0`);
  await untilMenu(later, 'title');
  await expect(button(later, /^Continue/)).toBeVisible();
});

test('an address with a build does not take the place of your run', async ({ page, context }) => {
  const own = await leaveARun(page);
  const later = await context.newPage();
  // Your own run's address opens on the title, whatever build is in it.
  await later.goto(`./?build=light&seed=${own}&scenes=0`);
  await untilMenu(later, 'title');
  // Any other plays at once, and is not kept.
  await open(later, 'build=light');
  await waitSteps(later, 20);
  await later.goto('./?scenes=0');
  await untilMenu(later, 'title');
  await choose(later, 'Continue');
  await untilMenu(later, null);
  expect((await runState(later)).seed).toBe(own);
  expect((await state(later)).build.legs).toBe('biped-legs');
});

test('the title hears of a run another tab has begun, and keeps the quality it was given', async ({
  page,
  context,
}) => {
  await openTitle(page, '?quality=medium');
  await button(page, /^Codex/).focus();
  const other = await context.newPage();
  await leaveARun(other);
  await other.close();
  await page.bringToFront();
  await expect(button(page, /^Continue/)).toBeVisible();
  await expect(button(page, /^Codex/)).toBeFocused();
  expect((await state(page)).picture.quality).toBe('medium');

  // The same with the codex over the title: closing it leads back to its entry.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeVisible();
  const third = await context.newPage();
  await openTitle(third);
  await choose(third, 'Continue');
  await waitSteps(third, 5);
  await third.close();
  await page.bringToFront();
  await page.keyboard.press('Escape');
  await expect(button(page, /^Codex/)).toBeFocused();
});

test('typing a seed does not hide that a new run takes the place of yours', async ({ page }) => {
  await leaveARun(page);
  await openTitle(page);
  await choose(page, 'New run');
  const note = page.getByRole('alert');
  await expect(note).toContainText('takes the place');
  await page.getByLabel('Seed').fill('1x');
  await expect(note).toContainText('takes the place');
  await page.keyboard.press('Enter');
  await expect(note).toContainText('whole number');
  await page.getByLabel('Seed').fill('1');
  await expect(note).toContainText('takes the place');
});

test('a key held since before a menu came up does nothing in it', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  await page.keyboard.down('Space');
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  await expect(button(page, /^Resume/)).toBeFocused();
  // Down already, so this is a repeat.
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await page.waitForTimeout(200);
  await untilMenu(page, 'pause');
  await page.keyboard.press('Space');
  await untilMenu(page, null);
});

test('a second tab hears of the settings, and of a run that ended', async ({ page, context }) => {
  await leaveARun(page);
  const other = await context.newPage();
  await openTitle(other);
  await expect(button(other, /^Continue/)).toBeVisible();
  await page.bringToFront();
  await page.keyboard.press('Escape');
  await choose(page, 'Settings');
  await setting(page, 'Screen shake').click();
  await page.keyboard.press('Escape');
  await choose(page, 'End the run');
  await choose(page, 'Press again');
  await expect(page.getByRole('dialog', { name: 'The end of the run' })).toBeVisible();

  await other.bringToFront();
  await choose(other, 'Settings');
  await expect(setting(other, 'Screen shake')).toHaveAttribute('aria-checked', 'false');
  await setting(other, 'Flashes').click();
  await other.keyboard.press('Escape');
  await expect(other.locator('#menus')).toContainText('1 run, 0 complete');
  await expect(button(other, /^Continue/)).toHaveCount(0);
  // What the other tab kept did not undo what this one had.
  await openTitle(page);
  await expect(page.locator('#menus')).toContainText('1 run, 0 complete');
});

test('holding Enter presses once, and a click beside the list keeps the focus', async ({
  page,
}) => {
  await openTitle(page);
  await beginRun(page);
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  await button(page, /^End the run/).focus();
  // A key that is already down repeats.
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(button(page, /^Press again/)).toBeFocused();
  expect((await runState(page)).ended).toBeNull();
  await page.mouse.click(4, 4);
  await expect(button(page, /^Press again/)).toBeFocused();
  // Going to another entry takes the question back.
  await page.keyboard.press('ArrowUp');
  await expect(button(page, /^End the run/)).toBeVisible();
});

test('a choice of quality takes hold at once, the bullets with it', async ({ page }) => {
  await openTitle(page);
  const width = () => page.locator('#game canvas').evaluate((it: HTMLCanvasElement) => it.width);
  const pick = async (name: string): Promise<void> => {
    const quality = setting(page, 'Quality');
    for (let i = 0; i < 4 && !(await quality.textContent())?.includes(name); i++) {
      await quality.press('ArrowRight');
    }
    await expect(quality).toContainText(name);
  };
  await choose(page, 'Settings');
  await pick('Low');
  await expect.poll(async () => (await state(page)).picture.quality).toBe('low');
  const low = await width();
  const triangles = async () => (await state(page)).picture.triangles;
  await expect.poll(triangles).toBeGreaterThan(0);
  const plain = await triangles();
  await pick('High');
  await expect.poll(async () => (await state(page)).picture.quality).toBe('high');
  await expect.poll(width).toBeGreaterThan(low);
  // The mech behind the menu casts shadows now, so it is drawn once more for them.
  await expect.poll(triangles).toBeGreaterThan(plain * 1.5);
});

test.describe('by touch', () => {
  test.use({ hasTouch: true });
  test('a second tap ends the run', async ({ page }) => {
    await openTitle(page);
    await beginRun(page);
    await page.keyboard.press('Escape');
    await untilMenu(page, 'pause');
    await button(page, /^End the run/).tap();
    await button(page, /^Press again/).tap();
    await expect(page.getByRole('dialog', { name: 'The end of the run' })).toBeVisible();
  });
});
