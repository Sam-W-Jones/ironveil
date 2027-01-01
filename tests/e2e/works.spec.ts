import { expect, test, type Page } from 'playwright/test';
import { defaultTuning } from '../../src/config/tuning';
import { bayOf, bayUp, dropAtFeet } from './bay';
import { readLayout, wordProblems } from './bayLayout';
import { open, openContent, state } from './game';
import { PAD, plugIn, tap } from './menus';
import { runState } from './run';

/** Scrap and upgrades in the refit bay (Phase 12): by key, by mouse and in words. */

/** What an upgrade costs, as the bay says it. */
const price = `${defaultTuning().scrap.upgradeCost} scrap`;

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { intervals: [50] });
const scrap = async (page: Page): Promise<number> => (await runState(page)).scrap;
const works = (page: Page) => page.getByRole('region', { name: 'Scrap and upgrades' });

/** A run's first room, with scrap for this many upgrades. */
async function runWith(page: Page, upgrades: number): Promise<string[]> {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await open(page, 'seed=7&debug=1&quality=low');
  for (let i = 0; i < upgrades; i++) await page.getByRole('button', { name: 'Give scrap' }).click();
  await poll(() => scrap(page)).toBeGreaterThanOrEqual(upgrades);
  return errors;
}

test('two presses of a key upgrade the part you wear, and the bay shows it at once', async ({
  page,
}) => {
  const errors = await runWith(page, 1);
  const had = await scrap(page);
  await page.locator('#game').click();
  // Nothing lies about, so it opens on the first part that could be upgraded.
  await page.keyboard.press('KeyE');
  await bayUp(page);
  const bay = bayOf(page);
  await expect(bay.current).toContainText('Core');
  await expect(works(page).getByRole('button').nth(0)).toContainText('Flashpoint');
  await bay.slot(2).click();
  await expect(bay.current).toContainText('Left arm');
  const [first, second] = [
    works(page).getByRole('button').nth(0),
    works(page).getByRole('button').nth(1),
  ];
  await expect(first).toContainText(new RegExp(`^RFlak belt${price}.*bursts into eight`));
  await expect(second).toContainText(/^TWalking fire/);
  // Any other key takes the first press back.
  await page.keyboard.press('KeyR');
  await expect(first).toContainText('Press again');
  await expect(works(page).getByRole('status')).toHaveText(
    `Press again to make Flak belt for ${had} scrap.`,
  );
  await page.keyboard.press('KeyT');
  await expect(first).not.toContainText('Press again');
  await expect(second).toContainText('Press again');
  await page.keyboard.press('KeyR');
  await page.keyboard.press('KeyR');
  await poll(async () => (await state(page)).build.leftArm).toBe('autocannon^flakbelt');
  expect(await scrap(page)).toBe(0);
  await expect(works(page).getByRole('button')).toHaveCount(0);
  await expect(works(page)).toContainText('Flak belt');
  await expect(bay.name).toHaveText('Autocannon');
  await expect(bay.name).toHaveClass(/\bupgraded\b/);
  await expect(works(page).getByRole('status')).toHaveText('Autocannon has Flak belt.');
  expect(errors).toEqual([]);
});

test('a controller’s bumper upgrades it too, and the bay names the bumpers', async ({ page }) => {
  await plugIn(page);
  const errors = await runWith(page, 1);
  await tap(page, PAD.x);
  await bayUp(page);
  // It opens on the core, which could be upgraded too.
  await tap(page, PAD.down);
  await tap(page, PAD.down);
  await expect(bayOf(page).current).toContainText('Left arm');
  await expect(works(page).getByRole('button').nth(0)).toContainText(/^LB.*Flak belt/);
  await expect(works(page).getByRole('button').nth(1)).toContainText(/^RB.*Walking fire/);
  await tap(page, PAD.bumper);
  await expect(works(page).getByRole('button').nth(1)).toContainText('Press again');
  await tap(page, PAD.bumper);
  await poll(async () => (await state(page)).build.leftArm).toBe('autocannon^walkingfire');
  expect(errors).toEqual([]);
});

test('two clicks strip a part from the floor, or upgrade it where it lies', async ({ page }) => {
  const errors = await runWith(page, 1);
  await page.getByLabel('build.rightArm').selectOption('autocannon');
  await poll(async () => (await state(page)).build.rightArm).toBe('autocannon');
  await dropAtFeet(page);
  await page.locator('#game').click();
  await page.keyboard.press('KeyE');
  await bayUp(page);
  const strip = works(page).getByRole('button', { name: /^Strip for \d scrap$/ });
  const worth = Number((await strip.textContent())!.match(/(\d) scrap/)![1]);
  const had = await scrap(page);
  await strip.click();
  expect(await scrap(page)).toBe(had);
  await works(page)
    .getByRole('button', { name: `Press again: ${worth} scrap` })
    .click();
  await poll(() => scrap(page)).toBe(had + worth);
  expect((await state(page)).salvage).toHaveLength(0);
  // A part taken off lies on the floor, and can be upgraded there as well.
  await bayOf(page).slot(3).click();
  await bayOf(page).remove.click();
  await poll(async () => (await state(page)).salvage.length).toBe(1);
  await works(page)
    .getByRole('button', { name: /^Walking fire/ })
    .click();
  await works(page)
    .getByRole('button', { name: /^Walking fire.*Press again/ })
    .click();
  await poll(async () => (await state(page)).salvage[0]!.partId).toBe('autocannon^walkingfire');
  expect(errors).toEqual([]);
});

test('what it says fits beside everything else, in a small window too', async ({ page }) => {
  const errors = await runWith(page, 0);
  // The most there can be to say: a modifier, two upgrades out of reach, and the legs over their limit.
  for (const [label, id] of [
    ['build.leftArm', 'autocannon+twin'],
    ['build.rightArm', 'missile-pod'],
    ['build.back', 'aegis-projector'],
  ] as const) {
    await page.getByLabel(label).selectOption(id);
  }
  await page.locator('#game').click();
  await page.keyboard.press('KeyE');
  await bayUp(page);
  await page.keyboard.press('Backquote');
  await page.keyboard.press('Digit3');
  await expect(works(page)).toContainText(`${price}, ${defaultTuning().scrap.upgradeCost} short`);
  await expect(page.locator('.bay-cost')).toContainText('Load over the limit');
  await fitsEverySize(page);
  expect(errors).toEqual([]);
});

test('an upgrade you have no power for still says what it costs, and that fits', async ({
  page,
}) => {
  const errors = await runWith(page, 1);
  // With a coupling's words under the mech as well.
  for (const [label, id] of [
    ['build.leftArm', 'charge-lance'],
    ['build.rightArm', 'arc-blade'],
    ['build.legs', 'fold-legs'],
    ['build.head', 'tracker'],
    ['build.back', 'vector-jets'],
  ] as const) {
    await page.getByLabel(label).selectOption(id);
  }
  // A core that supplies less than all of that draws.
  await openContent(page, 'parts.json');
  await page.getByLabel('fission-core.powerSupply').fill('10');
  await page.locator('#game').click();
  await page.keyboard.press('KeyE');
  await bayUp(page);
  await page.keyboard.press('Backquote');
  await page.keyboard.press('Digit3');
  await expect(works(page)).toContainText(new RegExp(`${price}, \\d+ power short`));
  await fitsEverySize(page);
  expect(errors).toEqual([]);
});

/** Looks at the open bay in windows of four sizes: no words may lie over others, or be cut short. */
async function fitsEverySize(page: Page): Promise<void> {
  for (const [width, height] of [
    [1280, 720],
    [960, 540],
    [1024, 768],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    await poll(async () => wordProblems(await readLayout(page))).toEqual([]);
  }
}
