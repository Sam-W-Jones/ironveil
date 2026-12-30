import { expect, test, type Page } from 'playwright/test';
import { fit } from './foes';
import { freeze, openContent, quietRoom, start, state, tuning, unfreeze, waitSteps } from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { intervals: [50] });
const sound = async (page: Page) => (await state(page)).sound;
const volumeIs = (page: Page, want: number) =>
  poll(async () => Math.abs((await sound(page)).volume - want) < 0.01).toBe(true);

/** Holds the left button over the game for `ms`, aiming up and to the right of the mech. */
/** Holds fire for this many steps of the game, however long a slow machine takes over them. */
async function holdFire(page: Page, steps: number): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.2);
  await page.mouse.down();
  await waitSteps(page, steps);
  await page.mouse.up();
}

test('sound starts on the first key press, follows the volume and mute, and waits in the background', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  const status = page.locator('#debug-panel .status');
  expect((await sound(page)).context).toBe('none');
  await expect(status).toContainText('sound starts on a key press or click');

  // A key the game does not use.
  await page.keyboard.press('KeyQ');
  await poll(async () => (await sound(page)).context).toBe('running');
  await volumeIs(page, tuning.sound.volume);
  await expect(status).toContainText('sound on');

  const mute = page.getByRole('checkbox', { name: 'muted' });
  await mute.check();
  await volumeIs(page, 0);
  await expect(status).toContainText('sound muted');
  await mute.uncheck();
  await page.getByLabel('sound.volume', { exact: true }).fill('0.2');
  await volumeIs(page, 0.2);

  await freeze(page);
  await poll(async () => (await sound(page)).context).toBe('suspended');
  await expect(status).toContainText('sound paused');
  await unfreeze(page);
  await poll(async () => (await sound(page)).context).toBe('running');

  // The Husks arrive and fire.
  await poll(async () => (await sound(page)).played.enemyShot).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('each of your shots makes a sound, and fire faster than the limit is held to it', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.keyboard.press('KeyQ');
  await poll(async () => (await sound(page)).context).toBe('running');

  // At 8 shots a second, every one is heard.
  await holdFire(page, 60);
  const steady = await sound(page);
  expect(steady.played.leftShot).toBeGreaterThanOrEqual(5);
  expect(steady.dropped).toBe(0);

  // A shot every two steps, against a 200 ms gap: most are skipped.
  await openContent(page, 'parts.json');
  await page.getByLabel('autocannon.fireRate').fill('30');
  await page.getByLabel('sound.minGapMs').fill('200');
  const started = Date.now();
  await holdFire(page, 60);
  const elapsed = Date.now() - started;
  const fast = await sound(page);
  expect(fast.dropped).toBeGreaterThan(0);
  expect(fast.played.leftShot - steady.played.leftShot).toBeLessThanOrEqual(elapsed / 200 + 2);
  expect(errors).toEqual([]);
});

test('each arm sounds like its own weapon, and the pulse and a fitted part are heard', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  // A key the game does not use.
  await page.keyboard.press('KeyG');
  await poll(async () => (await sound(page)).context).toBe('running');

  // A part from the floor, fitted from the bay, which stays open afterwards.
  const panel = page.getByRole('complementary', { name: 'Debug panel' });
  await panel.getByRole('button', { name: 'Drop part' }).click();
  await page.keyboard.press('KeyE');
  await poll(async () => (await state(page)).refit?.salvageId ?? null).not.toBeNull();
  await page.keyboard.press('Enter');
  await poll(async () => (await sound(page)).played.fit).toBe(1);
  await page.keyboard.press('Escape');
  await poll(async () => (await state(page)).refit).toBeNull();

  // Both arms fire, each with its own sound.
  await panel.getByLabel('build.leftArm').selectOption('autocannon');
  await panel.getByLabel('build.rightArm').selectOption('scattergun');
  await panel.getByLabel('build.back').selectOption('pulse');
  await holdFire(page, 72);
  const fired = await sound(page);
  expect(fired.played.leftShot).toBeGreaterThan(0);
  expect(fired.played.rightShot).toBeGreaterThan(0);

  // The pulse starts charged.
  await page.keyboard.press('KeyQ');
  await poll(async () => (await sound(page)).played.pulse).toBe(1);
  expect(errors).toEqual([]);
});

test('a hit that takes a part offline is heard', async ({ page }) => {
  // Stress mode keeps enemy bullets flying, so the hits come quickly.
  const errors = await start(page, '&stress=200&debug=1');
  // The click on the toggle starts the sound.
  await page.getByRole('checkbox', { name: 'invulnerable' }).uncheck();
  await expect.poll(async () => (await sound(page)).played.partLost).toBeGreaterThan(0);
  expect((await state(page)).player.offline.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('thrusters are heard for as long as they burn, and tracks and heavy feet in place of them', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  // A key the game does not use.
  await page.keyboard.press('KeyG');
  await poll(async () => (await sound(page)).context).toBe('running');
  const legs = async () => (await sound(page)).legs;
  await poll(async () => (await legs()).rush).toBeGreaterThan(0);
  const rest = (await legs()).rush;
  await page.keyboard.down('KeyS');
  await poll(async () => (await legs()).rush).toBeGreaterThan(rest * 1.3);
  await page.keyboard.up('KeyS');

  // The world waits while the bay is open, and so do they.
  const panel = page.getByRole('complementary', { name: 'Debug panel' });
  await panel.getByRole('button', { name: 'Drop part' }).click();
  await page.keyboard.press('KeyE');
  await poll(async () => (await state(page)).refit).not.toBeNull();
  await poll(async () => (await legs()).rush).toBe(0);
  await page.keyboard.press('Escape');
  await poll(async () => (await legs()).rush).toBeGreaterThan(0);

  // Six legs are heard as they come down.
  await fit(page, { legs: 'siege-legs' });
  await poll(async () => (await legs()).rush).toBe(0);
  const { steps } = await sound(page);
  await page.keyboard.down('KeyW');
  await poll(async () => (await sound(page)).steps).toBeGreaterThan(steps);
  await page.keyboard.up('KeyW');

  // Tracks clatter while they run, and not after.
  await fit(page, { legs: 'crawler-legs' });
  expect((await legs()).rush).toBe(0);
  await page.keyboard.down('KeyS');
  await poll(async () => (await legs()).tracks).toBeGreaterThan(0);
  await page.keyboard.up('KeyS');
  await poll(async () => (await legs()).tracks).toBe(0);
  expect(errors).toEqual([]);
});
