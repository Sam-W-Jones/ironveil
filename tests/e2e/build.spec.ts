import { expect, test, type Page } from 'playwright/test';
import { quietRoom, start, state, toPage, waitSteps } from './game';

/** The start build in builds.json. */
const START = {
  core: 'fission-core',
  legs: 'biped-legs',
  leftArm: 'autocannon',
  rightArm: null,
  head: null,
  back: null,
};

/** Clicks once to fire to the right, and says how many bullets that made. */
async function oneShot(page: Page): Promise<number> {
  // Once the last shot's bullets are gone, so none leave while counting.
  await expect.poll(async () => (await state(page)).bullets.player).toBe(0);
  const { player } = await state(page);
  const aim = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(aim.x, aim.y);
  await page.mouse.down();
  await page.mouse.up();
  return (await waitSteps(page, 6)).bullets.player;
}

test('the panel fits a part in each slot, and the gun follows the left arm', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const panel = page.locator('#debug-panel');
  expect((await state(page)).build).toEqual(START);
  await expect(panel.getByLabel('build.leftArm')).toHaveValue('autocannon');
  await expect(panel.getByLabel('build.rightArm')).toHaveValue('');
  // The core and legs cannot be emptied.
  await expect(panel.getByLabel('build.core').locator('option')).toHaveText(['fission-core']);
  await expect(panel.getByLabel('build.leftArm').locator('option')).toHaveText([
    'empty',
    'autocannon',
    'scattergun',
  ]);

  expect(await oneShot(page)).toBe(1);

  // The scattergun fires six at once, two shots a second.
  await panel.getByLabel('build.leftArm').selectOption('scattergun');
  await expect.poll(async () => (await state(page)).build.leftArm).toBe('scattergun');
  expect((await state(page)).mech.gun).toEqual({
    patternId: 'scattergun',
    fireRate: 2,
    heatPerShot: 12,
  });
  // The picker lets go, so the keys go back to the game.
  await expect(panel.getByLabel('build.leftArm')).not.toBeFocused();
  expect(await oneShot(page)).toBe(6);

  // An empty arm fires nothing.
  await panel.getByLabel('build.leftArm').selectOption('');
  await expect.poll(async () => (await state(page)).mech.gun).toBeNull();
  expect(await oneShot(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('a focused picker leaves letters to the game, not to choosing a part', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  const picker = page.getByLabel('build.leftArm');
  // Once the panel shows the build: it leaves a focused picker alone.
  await expect(picker).toHaveValue('autocannon');
  await picker.focus();
  const before = (await state(page)).player;
  // S would jump to the scattergun by name. Held for a few steps, it walks
  // the mech down instead.
  await page.keyboard.down('KeyS');
  const after = (await waitSteps(page, 5)).player;
  await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyA');
  await expect(picker).toHaveValue('autocannon');
  expect((await state(page)).build.leftArm).toBe('autocannon');
  expect(after.y).toBeGreaterThan(before.y);
  expect(errors).toEqual([]);
});

test('?build= picks a build from builds.json, and an unknown one warns', async ({ page }) => {
  const errors = await start(page, '&build=start');
  expect((await state(page)).build).toEqual(START);
  expect(errors).toEqual([]);

  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('build')) {
      warnings.push(message.text());
    }
  });
  const more = await start(page, '&build=nope');
  expect((await state(page)).build).toEqual(START);
  expect(warnings).toEqual(['no build "nope" in builds.json: starting with the default']);
  expect(more).toEqual([]);
});
