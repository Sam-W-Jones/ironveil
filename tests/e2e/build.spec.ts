import { expect, test, type Page } from 'playwright/test';
import {
  colourAt,
  freeze,
  near,
  quietRoom,
  rgb,
  start,
  state,
  toPage,
  tuning,
  unfreeze,
  waitSteps,
} from './game';

/** The start build in builds.json. */
const START = {
  core: 'fission-core',
  legs: 'biped-legs',
  leftArm: 'autocannon',
  rightArm: null,
  head: null,
  back: null,
};

/**
 * The colour of the mech where its right arm's barrel would be, with the
 * aim to the right: below the centre, inside the body's outline.
 */
async function rightBarrelColour(page: Page): Promise<number[]> {
  await freeze(page);
  const { player } = await state(page);
  const colour = await colourAt(
    page,
    await toPage(page, player.x + 12, player.y + tuning.arms.spread),
  );
  await unfreeze(page);
  return colour;
}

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

test('the panel fits a part in each slot, and each arm fires its own gun', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const panel = page.locator('#debug-panel');
  expect((await state(page)).build).toEqual(START);
  await expect(panel.getByLabel('build.leftArm')).toHaveValue('autocannon');
  await expect(panel.getByLabel('build.rightArm')).toHaveValue('');
  // The core and legs cannot be emptied.
  await expect(panel.getByLabel('build.core').locator('option')).toHaveText([
    'fission-core',
    'overclocked-core',
  ]);
  await expect(panel.getByLabel('build.leftArm').locator('option')).toHaveText([
    'empty',
    'autocannon',
    'scattergun',
    'beam-cutter',
    'charge-lance',
  ]);

  expect(await oneShot(page)).toBe(1);

  // The scattergun fires six at once, two shots a second.
  await panel.getByLabel('build.leftArm').selectOption('scattergun');
  await expect.poll(async () => (await state(page)).build.leftArm).toBe('scattergun');
  expect((await state(page)).mech.guns.leftArm).toEqual({
    patternId: 'scattergun',
    fireRate: 2,
    heatPerShot: 12,
    barrelLength: 16,
    charge: null,
    single: false,
  });
  // The picker lets go, so the keys go back to the game.
  await expect(panel.getByLabel('build.leftArm')).not.toBeFocused();
  expect(await oneShot(page)).toBe(6);

  // Both arms fire from the one button: six pellets and an autocannon round.
  await panel.getByLabel('build.rightArm').selectOption('autocannon');
  await expect.poll(async () => (await state(page)).build.rightArm).toBe('autocannon');
  expect(await oneShot(page)).toBe(7);
  // The mech now has a barrel on each side.
  expect(near(await rightBarrelColour(page), rgb(tuning.mech.barrelColor))).toBe(true);

  // Empty arms fire nothing.
  await panel.getByLabel('build.leftArm').selectOption('');
  await panel.getByLabel('build.rightArm').selectOption('');
  await expect
    .poll(async () => (await state(page)).mech.guns)
    .toEqual({ leftArm: null, rightArm: null });
  expect(await oneShot(page)).toBe(0);
  expect(near(await rightBarrelColour(page), rgb(tuning.mech.bodyColor))).toBe(true);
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
