import { expect, test, type Page } from 'playwright/test';
import { bayOf, bayUp, pressAndWait } from './bay';
import { readLayout, wordProblems } from './bayLayout';
import { open, state } from './game';

/** Parts that go together (Phase 12): what the bay says of them, and what the codex keeps. */

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { intervals: [50] });
const couplings = (page: Page) => page.getByRole('status', { name: 'Couplings' });

/** A run's first room, the bay open, and a mech that wears these. */
async function bayWith(page: Page, build: Readonly<Record<string, string>>): Promise<string[]> {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await open(page, 'seed=7&debug=1&quality=low');
  for (const [slot, id] of Object.entries(build)) {
    await page.getByLabel(`build.${slot}`).selectOption(id);
    await poll(async () => (await state(page)).build[slot as 'leftArm']).toBe(id);
  }
  await page.locator('#game').click();
  await page.keyboard.press('KeyE');
  await bayUp(page);
  return errors;
}

test('a coupling is named the first time it is made, and the codex keeps it', async ({ page }) => {
  const errors = await bayWith(page, { rightArm: 'charge-lance', leftArm: 'arc-blade' });
  const bay = bayOf(page);
  // The bay takes the blade off, and with it goes the coupling.
  await pressAndWait(page, 'Digit3', await state(page));
  await page.keyboard.press('KeyX');
  await poll(async () => (await state(page)).build.leftArm).toBeNull();
  await expect(couplings(page)).toHaveText('');
  await bay.equip.click();
  await poll(async () => (await state(page)).build.leftArm).toBe('arc-blade');
  await expect(couplings(page)).toContainText('Long edge');
  await expect(couplings(page)).toContainText('leaves it as a wave');
  await page.keyboard.press('Escape');
  await poll(async () => (await state(page)).refit).toBeNull();

  await page.keyboard.press('KeyC');
  const codex = page.getByRole('dialog', { name: 'Codex' });
  await expect(codex).toBeVisible();
  await codex.getByRole('option', { name: 'Arc blade' }).click();
  await expect(codex.getByRole('article')).toContainText('With the Charge lance.');
  expect(errors).toEqual([]);
});

test('a part says what it works with, in any window, beside a coupling', async ({ page }) => {
  // One coupling, and a rack that works with the pod beside a sight that has nothing to aim.
  const errors = await bayWith(page, {
    ...{ leftArm: 'bulwark-shield', rightArm: 'arc-blade' },
    ...{ back: 'missile-rack', head: 'laser-sight' },
  });
  await page.keyboard.press('Backquote');
  await pressAndWait(page, 'Digit6', await state(page));
  const part = page.getByRole('region', { name: 'Selected part' });
  await expect(part).toContainText('With no missile arm, it fires one slow missile');
  await expect(couplings(page)).toContainText('Discus');
  for (const [width, height] of [
    [1280, 720],
    [960, 540],
    [1024, 768],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await poll(async () => wordProblems(await readLayout(page))).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('two couplings found at once leave the mech to be seen', async ({ page }) => {
  // What it had when the bay was opened is not news: these are put on while it is open.
  const errors = await bayWith(page, { rightArm: 'pile-driver' });
  for (const [slot, id] of [
    ['leftArm', 'bulwark-shield'],
    ['legs', 'slip-legs'],
  ] as const) {
    await page.getByLabel(`build.${slot}`).selectOption(id);
    await poll(async () => (await state(page)).build[slot]).toBe(id);
  }
  await page.keyboard.press('Backquote');
  const [width, height] = [960, 540];
  await page.setViewportSize({ width, height });
  await expect(couplings(page)).toContainText('Discus');
  await expect(couplings(page)).toContainText('Through-wall');
  await expect(couplings(page).getByText('Found', { exact: true })).toHaveCount(2);
  await poll(async () => wordProblems(await readLayout(page))).toEqual([]);
  const box = await couplings(page).boundingBox();
  expect(box!.height).toBeLessThan(height * 0.21);
  expect(errors).toEqual([]);
});
