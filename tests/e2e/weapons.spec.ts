import { expect, test } from 'playwright/test';
import { oneShot, quietRoom, start, state, toPage, waitSteps } from './game';

test('the charge lance charges while the button is held, and fires one bolt when let go', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByLabel('build.leftArm').selectOption('charge-lance');
  await expect.poll(async () => (await state(page)).build.leftArm).toBe('charge-lance');

  const { player } = await state(page);
  const aim = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(aim.x, aim.y);
  await page.mouse.down();
  // A full charge takes 1000 ms, 60 steps.
  const held = await waitSteps(page, 70);
  expect(held.weapon.charge.leftArm).toBe(1);
  expect(held.bullets.player).toBe(0);

  await page.mouse.up();
  await expect.poll(async () => (await state(page)).bullets.player).toBe(1);
  const after = await state(page);
  expect(after.weapon.charge.leftArm).toBe(0);
  // The lance's heat load of 6, plus a full shot's 30, less any cooling since.
  expect(after.weapon.heat).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test('each weapon fires its own pattern from the right arm, and each shot is heard', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  // A key the game does not use starts the sound.
  await page.keyboard.press('KeyG');
  await page.getByLabel('build.leftArm').selectOption('');
  const heard = async () => (await state(page)).sound.played.rightShot;

  // One round, eight pellets, one beam.
  for (const [weapon, bullets] of [
    ['autocannon', 1],
    ['scattergun', 8],
    ['beam-cutter', 1],
  ] as const) {
    await page.getByLabel('build.rightArm').selectOption(weapon);
    await expect.poll(async () => (await state(page)).mech.guns.rightArm?.patternId).toBe(weapon);
    const before = await heard();
    expect(await oneShot(page), weapon).toBe(bullets);
    await expect.poll(heard).toBeGreaterThan(before);
  }
  // The beam ends at its range, 220 px, long before the wall 600 px away.
  expect((await waitSteps(page, 20)).bullets.player).toBe(0);

  // The charge lance fires one bolt when let go, after its shortest charge.
  await page.getByLabel('build.rightArm').selectOption('charge-lance');
  await expect.poll(async () => (await state(page)).build.rightArm).toBe('charge-lance');
  const before = await heard();
  const { player } = await state(page);
  const aim = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(aim.x, aim.y);
  await page.mouse.down();
  await waitSteps(page, 20);
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).bullets.player).toBe(1);
  await expect.poll(heard).toBeGreaterThan(before);
  expect(errors).toEqual([]);
});
