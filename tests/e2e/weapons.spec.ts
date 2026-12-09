import { expect, test } from 'playwright/test';
import { quietRoom, start, state, toPage, waitSteps } from './game';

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
