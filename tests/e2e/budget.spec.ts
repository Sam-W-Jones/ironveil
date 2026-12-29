import { expect, test } from 'playwright/test';
import { floorShare } from '../../src/sim/heat';
import {
  freeze,
  hudColour,
  near,
  openContent,
  quietRoom,
  rgb,
  start,
  state,
  thickBars,
  tuning,
  unfreeze,
} from './game';

test('the panel shows the budgets, and a hot part puts a floor on the heat bar', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await thickBars(page);
  const status = page.locator('#debug-panel .status');
  await expect(status).toContainText('power 4/10 · heat load 0');
  await expect(status).toContainText('weight 7/12');

  // The scattergun adds 8 standing heat: the heat rises to it at once, and
  // the left end of the heat bar shows it in a colour of its own.
  await page.getByLabel('build.rightArm').selectOption('scattergun');
  await expect(status).toContainText('power 7/10 · heat load 8');
  await expect.poll(async () => (await state(page)).weapon.heat).toBe(8);
  await freeze(page);
  const floor = floorShare((await state(page)).mech.heat);
  expect(floor).toBeGreaterThan(0.02);
  expect(floor).toBeLessThan(0.5);
  expect(near(await hudColour(page, 'HEAT', floor / 2), rgb(tuning.hud.heatFloorColor))).toBe(true);
  expect(near(await hudColour(page, 'HEAT', (1 + floor) / 2), rgb(tuning.hud.trackColor))).toBe(
    true,
  );
  await unfreeze(page);

  // Legs that carry 5 under 11 weight: 6 over, 24% slower.
  await openContent(page, 'parts.json');
  await page.getByLabel('biped-legs.carry').fill('5');
  await expect(status).toContainText('weight 11/5 · speed 76%');
  const { mech } = await state(page);
  expect(mech.player.moveSpeed).toBeCloseTo(220 * 0.76, 9);
  expect(mech.dash.distance).toBeCloseTo(140 * 0.76, 9);

  // The panel fits past the power limit, so any build can be tried, and
  // says when a build is over it.
  await page.getByLabel('fission-core.powerSupply').fill('5');
  await expect(status).toContainText('power 7/5, over');
  await page.getByLabel('build.leftArm').selectOption('scattergun');
  await expect.poll(async () => (await state(page)).build.leftArm).toBe('scattergun');
  await expect(status).toContainText('power 8/5, over');
  expect(errors).toEqual([]);
});
